# SmartNShine Institutional TPO Dashboard Architecture

## Overview

The SmartNShine TPO (Training & Placement Officer) Dashboard is an institutional SaaS platform integrated natively into SmartNShine (`smartnshine.app`). It allows colleges and universities to manage students, monitor AI resume preparation, track AI mock interview performance, distribute career assignments, and assess student placement readiness without duplicating any existing student tools.

---

## Architecture & Data Isolation

### Institutional Multi-Tenancy

- **Middleware Isolation (`server/middleware/tpo.middleware.js`)**:
  - `isTpo`: Enforces `role === "tpo"`, account status, and checks the current campus subscription on every request.
  - `validateStudentAccess`: Confirms that the target student is actively enrolled in the requesting TPO's institution and has granted explicit consent.
  - `auditLog`: Immutably records every TPO read and write interaction on student records into `TPOAuditLog`.

---

## Campus subscriptions

In **Admin → Campus & TPO Management** (`/admin/institutions`), search by campus or primary officer. Use **Assign subscription** to replace the original Campus plan, or **Manage subscription** to change the plan, student limit, price, payment status, dates and included features. The plan name is a custom label. The selected permissions and seat limit control access for every officer at that institution.

- **Paid** and **Waived** permit access when the campus and plan are active. **Pending** blocks access. Admins record INR amounts and verify payment manually. Saving changes never initiates a payment.
- The start date and expiry date are inclusive in Asia/Kolkata. Access is checked on each request, including requests from existing sessions. Campus suspension, a paused or cancelled plan, invalid terms and dates outside the subscription window block access. Renewing a plan retains all student links.
- **Renew for one year** extends the current term by a year, or starts a new year today for an expired plan. Confirm dates, amount, payment status and plan status before saving. Changes take effect immediately. There is no recurring charge or automatic renewal.
- The overview, directory and settings are core features. Bulk import, advanced analytics and readiness, detailed reports and exports, assignments, and announcements are individually selectable. The campus plan does not change a student's personal subscription.
- For compatibility, campuses without `campusSubscription` remain on their existing seat-limited plan with all portal features and no expiry. This includes campuses provisioned by older clients or the CLI. Use **Assign subscription** to set their dates. An assigned plan cannot be cleared by submitting null.
- The admin API accepts a complete `campusSubscription` object on creation and on edits. Seat-only edits leave the subscription unchanged. Updates to limits and terms are logged in `AdminLog` within the same transaction.

The following example sets a 500-seat campus plan with three optional features.

```json
{
  "studentLimit": 500,
  "campusSubscription": {
    "plan": "Campus Pro",
    "amount": 50000,
    "paymentStatus": "paid",
    "status": "active",
    "startDate": "2027-01-01",
    "endDate": "2027-12-31",
    "features": ["bulkImport", "analytics", "reports"]
  }
}
```

Run `node tests/campus-subscription.mjs` from `client` to check the admin form and TPO sign-in after renewal.

## Student seat limits

All officers, departments and batches at a campus share the admin-configured `Institution.studentLimit` of 1 to 500,000 seats. Each pending invitation or active enrollment occupies one seat. An expired invitation stays reserved until the officer cancels or renews it. Cancellation and deactivation free a seat. Reactivation requires prior consent and an available seat.

Before rollout, check **Admin → Campus & TPO Management** for campuses missing a valid limit or already above capacity. Reconcile those records against the purchased subscription. Invitations, activation and student announcement access are blocked while the campus has an invalid limit or exceeds it. New campuses created from the command line require `--student-limit=500` with the purchased count substituted.

Seat allocation requires MongoDB transactions on a replica set or sharded cluster. The server writes the campus version before counting seats within the transaction. Every new code path that grants a seat or changes a limit must use `withStudentSeatTransaction`. Bulk imports commit per row and report rejected rows in `results.errors`.

Run `node --test tests/tpo-student-limit.test.js` from `server` with `mongod` on PATH for the disposable replica-set tests. Run `node tests/tpo-student-limit.mjs` from `client` with Playwright Chromium or set `TEST_CHROME_PATH` to a local Chrome executable.

---

## Database Models Summary

| Model                  | Path                                          | Purpose                                                                                      |
| ---------------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `Institution`          | `server/models/Institution.model.js`          | College metadata, logo, verified status, departments, academic batches, and formula settings |
| `StudentInstitution`   | `server/models/StudentInstitution.model.js`   | Student-institution link, consent tracking, roll number, department & batch assignment       |
| `Assignment`           | `server/models/Assignment.model.js`           | TPO-created career assignments (ATS resume creation, technical mock interview, etc.)         |
| `AssignmentSubmission` | `server/models/AssignmentSubmission.model.js` | Tracks student task completion linked to actual `Resume` or `InterviewSession` records       |
| `Announcement`         | `server/models/Announcement.model.js`         | Targeted notices and placement schedules with read receipts and priority pinning             |
| `ReadinessSnapshot`    | `server/models/ReadinessSnapshot.model.js`    | Explainable readiness scores, sub-pillar performance breakdown, and recommendation trends    |
| `TPOAuditLog`          | `server/models/TPOAuditLog.model.js`          | Immutable institutional audit log trail                                                      |

---

## AI Readiness Engine Formula

$$\text{ReadinessScore} = 0.30 \times R_{resume} + 0.40 \times R_{interview} + 0.20 \times R_{technical} + 0.10 \times R_{engagement}$$

### Normalization Rule

Missing assessment signals (e.g. fresh students who have not yet undertaken a mock interview) are **not penalized as zero**. Instead, the remaining available component weights are dynamically scaled to 100%, and actionable recommendations are generated.

---

## Routes & Pages

### Public Routes

- `/tpo/login`: TPO Officer Authentication
- `/tpo/register`: Institution Onboarding Form
- `/tpo/accept-invite`: Student Invitation Acceptance & Privacy Consent

### Protected TPO Routes (`/tpo/*`)

- `/tpo/dashboard`: Cohort KPI Overview & Readiness Spectrum
- `/tpo/students`: Student Roster, Single & Bulk CSV Invitations, Department/Batch Filtering
- `/tpo/students/:studentId`: Comprehensive Student Career Drilldown
- `/tpo/resume-analytics`: Intelligence on skills frequency, template adoption, and section completeness
- `/tpo/interview-analytics`: AI Voice & Text Mock Interview benchmark analytics
- `/tpo/readiness`: AI Readiness Engine, scoring formula, and batch recalculation
- `/tpo/assignments`: Career preparation task management and submission tracking
- `/tpo/announcements`: Institutional noticeboard with priority pinning
- `/tpo/leaderboard`: Readiness rankings and cohort champions
- `/tpo/reports`: Department comparisons, batch progress, and CSV exports
- `/tpo/settings`: Department/Batch management, authorized TPO staff, and formula weights
