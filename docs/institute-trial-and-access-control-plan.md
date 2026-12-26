# Institute free trial + access control plan

Date: 2026-12-24 · Status: Phases 0–3 built on `feat/campus-trial-access-control`

## 1. Where we are today (audit findings)

### Institutes
- `Institution` has only `status: active | suspended` and `studentLimit`. There is **no plan, trial, start date or end date**.
- Students linked to a campus (`StudentInstitution.status = "active"`) get **nothing extra**. Every limit check (`checkUsageLimit`, `checkAIQuota`, `getInterviewAccess`, `getResumeAccess`) looks only at the student's personal `user.subscription.tier`. So a campus student is a plain free user, even though the pricing page promises "Unlimited Campus-Wide".
- TPO accounts are hard-coded to unlimited "campus" access in `checkSubscription`. A TPO account is never limited, even when the campus is expired.

### Access control bugs (independent of the trial)
| # | Problem | Where | Effect |
|---|---|---|---|
| A1 | **Security:** career-application admin routes only check login, not admin role | `server/routes/careerApplication.routes.js` | Any logged-in user can list, read, edit and **delete** every job applicant's data |
| A2 | `checkAIQuota` reads the tier from `req.user`, but on routes without `checkSubscription` that is the JWT payload `{userId, email}`, so it has no tier | `ats.routes.js` (`/match-score`, skills…), `career.routes.js` | Pro users are capped at the free 10 AI calls/month on these routes; admins are also treated as free |
| A3 | Monthly usage counters are never reset (only an admin can reset them manually, or a new payment resets them) | `User.resetMonthlyUsage` is never called | "1 resume / 1 download per month" on Free is really **1 for the account's whole life** |
| A4 | ATS scan limit (`atsScansPerMonth`: free 0, one-time 1) is defined but never checked or counted | `ats.routes.js /analyze-resume` | ATS scans are unlimited on every plan, apart from the AI quota |
| A5 | `requireFeature` / `requireTier` / `requirePremium` are never used | `subscription.middleware.js` | Pro-only features (portfolio publish, cover letter) are open to everyone |
| A6 | `Template.isPremium` exists but is never enforced | template selection and download | Free users get all 11 templates (pricing says 3) |
| A7 | Plan limits live in 3 places that disagree (User model, `aiUsageTracker`, `interview-access.service`, plus the pricing table) | — | Changing a plan means editing 4 files, and they drift apart |

## 2. Target design: one entitlement resolver

Add `server/services/entitlements.service.js` with a single function:

```
resolveEntitlements(user) -> {
  source: "personal" | "campus" | "admin",
  tier: "free" | "one-time" | "pro" | "campus",
  limits: { resumesPerMonth, downloadsPerMonth, atsScansPerMonth,
            aiGenerationsPerMonth, aiExtractionsPerDay, interviewsPerMonth },
  features: { premiumTemplates, portfolioPublish, coverLetter, ... },
  campus?: { institutionId, name, planType: "trial" | "paid", endsAt, daysLeft }
}
```

Rules:
1. Load the student's personal subscription → personal limits.
2. If the student has an **active** `StudentInstitution` link **and** the institution plan is active (`now < endsAt`, not suspended) → campus limits.
3. Take the **more generous of the two**, limit by limit (a Pro student at a trial campus keeps Pro).
4. All plan limits live in one `PLAN_LIMITS` table in `server/config/plans.js`. The User model methods, `checkAIQuota`, interview access and `getUsageStats` all read from it.

`checkSubscription` puts the result on `req.entitlements`; every gate reads from that. Expiry is checked **at request time** (compare `endsAt` to now), so access stops at the exact moment without needing a cron job.

## 3. How the institute free trial works (built)

Built on the existing `Institution.campusSubscription` (added in PR #143), not a new field.

### Data model
- A trial is a campus subscription with `paymentStatus: "trial"`, `amount: 0` and `plan: "Free trial"`.
- It runs in **15-day slots**: the period from `startDate` to `endDate`, counting both days in IST, must be a multiple of 15 (`campusPlanError`).
- `trialPlan(start)` creates the first slot. `extendTrialPlan(plan, today)` adds one more slot; a trial that has already ended gets a fresh 15-day slot starting today.
- `campusAccess()` returns `trial: true` and gives a trial-specific "trial ended" message on expiry.

### Admin
- `POST /api/admin/institutions/:id/trial` with `{action: "start" | "extend"}`. Each call is recorded in `AdminLog`.
  - "start" is refused if the campus already has an active plan, or a paid or waived plan that has not expired.
  - "extend" works only on a trial.
- `POST /api/admin/institutions` with `startTrial: true` creates the campus on a trial.
- Admin UI → Institutions → Manage subscription:
  - "Start 15-day free trial" button.
  - "Free trial" payment option (amount locked at ₹0, expiry date locked).
  - "Extend trial by 15 days" button.
  - To convert, switch the payment status to Paid, then set the amount and dates.
  - A paid or waived plan that has not expired cannot be switched to a trial, in the form or through `PATCH /api/admin/institutions/:id`. Cancel the plan and save first.

### Students
- `services/campusEntitlement.service.js` resolves the student's campus plan on every request, from an active `StudentInstitution` link to a campus whose `campusAccess` is active. Legacy campuses with no `campusSubscription` count as paid.
- Each limit is the **more generous** of the student's own plan and the campus plan (`User.getUsageLimit`, `canAccessFeature`, `isPremiumUser`). The campus plan also applies to the AI quota, interview access (`accessTier: "campus"`, monthly allowance) and resume access.
- If the lookup fails, the student falls back to their own plan.

| Student limit | Trial | Paid campus |
|---|---|---|
| Resumes / downloads | Unlimited | Unlimited |
| AI generations / month | 100 | Unlimited |
| ATS scans / month | 20 | Unlimited |
| Cover letters / month | 10 | Unlimited |
| AI interviews / month | 3 | 10 |

### Expiry
- Access stops at the end of the trial's last day (IST), because it is checked on every request.
- Officers are blocked by the existing `campusAccessError`.
- Students drop back to their own plan. No data is deleted.

### What students and officers see
- Placement officer dashboard: a "Free trial · N days left" banner.
- Officer settings: "Free trial" instead of a payment status.
- Students: a "Campus trial · Provided by <college>" badge, and the campus interview allowance on the AI Interview page.

### Trial reminders
- `services/campusTrialReminder.service.js` runs every 6 hours.
- It emails the campus contact and all active officers 3 days before the end, 1 day before, and once when the trial ends (within 3 days of the end). It also creates an admin notification.
- If an email fails, the claim is released and the next run retries it.
- Sent reminders are recorded in `Institution.trialRemindersSent` (key `endDate:3d` / `:1d` / `:ended`) and claimed atomically, so several servers never send the same email twice.
- An extension moves the end date, so its reminders are new.

### Premium templates in the editor
- The template picker marks templates with `Template.isPremium` as "Premium" for users without "all-templates", and explains that downloading needs a paid plan.
- It reads `/resume/templates/public` and `canUseAllTemplates` from `/subscription/usage`, so it matches the download check.
- No template is premium until an admin marks one in Template Management.

## 4. Delivery order (fastest path)

**Phase 0: security and correctness fixes (about half a day, ship first)**
- A1 career-application routes → `requireAdmin`.
- A2 `checkAIQuota` loads the user (or `checkSubscription` runs first) on every route that uses it.
- A3 lazy monthly reset in `checkSubscription` (reset when `lastResetDate` is in an earlier calendar month).
- Tests for each.

**Phase 1: entitlement resolver (about 1 day)**
- `config/plans.js` as the single limits table; refactor the User methods, `aiUsageTracker` and `interview-access` to use it.
- `resolveEntitlements` plus `req.entitlements`; `GET /api/subscription/entitlements` for the client.
- TPO unlimited access only while the campus plan is active.

**Phase 2: institute trial (about 1–1.5 days)**
- `Institution.plan` schema plus a migration (existing campuses → `paid` with no end date, so nothing breaks).
- Admin UI: start trial / extend / convert / end, and a plan column in the institutions list.
- TPO banner and read-only mode on expiry; student "provided by college" badge.
- Daily reminder job and emails.

**Phase 3: close the remaining feature gaps (built)**
- A4 `/api/ats/analyze-resume` checks `atsScansPerMonth` and counts successful scans (`trackUsage("ats")`). Free: 1 scan a month, one-time: 1, Pro: unlimited, campus trial: 20, paid campus: unlimited.
- A5 `POST /api/portfolio/:id/publish` runs `checkPortfolioPublishAccess`. Free: build and preview only; one-time: 1 live portfolio; Pro and campus students: unlimited. Portfolios that are already live are not taken down. There is no cover-letter endpoint, so there is nothing to lock.
- A6 `/resume/track-download` and `/resume/export-pdf` run `checkTemplateAccess`. A template with `Template.isPremium = true` downloads only on plans with `all-templates` (one-time, Pro, campus). No template is premium yet: an admin marks one with `PUT /api/admin/templates/:id {"isPremium": true}`. The Editor sends the selected template, so an unsaved switch is checked too.
- `incrementUsage` now uses an atomic `$inc`.
- Tests: `server/tests/feature-gates.test.js` (part of `npm run test:access`).

**Still open**
- The template picker does not show a lock icon yet; the user sees the upgrade modal when they download.
- Browser-print downloads are checked through `track-download`, which the client calls before printing. A modified client could skip that call.
- The client still reads `subscription.tier` in about 14 places instead of one entitlements context.

## 5. Decisions needed

| Question | Recommended default |
|---|---|
| Trial length | **Decided:** 15 days, extendable in 15-day slots |
| Seats on trial | 100 students |
| Student limits on trial | Pro-like resume features (unlimited resumes and downloads, all templates), **AI 100/month, ATS 20/month, interviews 3/month** |
| Limits on a paid campus | Same as Pro, interviews 10/month (configurable per campus) |
| After expiry | Students → personal plan, data kept; TPO dashboard read-only |
| Who can start a trial | Admin only (no self-serve sign-up yet) |
| Existing campuses | Migrated to `paid` with no end date (no behaviour change) |
| Free plan after the fixes | **Built:** 1 ATS scan a month, portfolio preview only, premium templates locked once an admin flags them. **Still to decide:** which templates are premium (pricing says 3 free) |

## 6. Single limits table (built)
`server/config/plans.js` holds every plan limit and feature: `PLAN_LIMITS`, `PLAN_FEATURES`, `CAMPUS_STUDENT_LIMITS`, `AI_QUOTA_LIMITS` and the interview constants. The User model, `checkAIQuota`, interview access and campus entitlements all import it. `FREE_ATS_SCANS_PER_MONTH` (currently 1) is one constant there. Keep the client pricing table in step when changing a value.
