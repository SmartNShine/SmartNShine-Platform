# College promotional campaigns

A campaign gives verified students of one college the Pro plan for free, for a fixed number of
days, with a seat limit and a cap on each costly feature. Students can only reach it from an
invitation link. SGGS is the first campaign; other colleges are added in the admin panel.

## Set up a campaign

1. **Admin > Promotional Campaigns > New campaign.** Fill in the college, its email domain, seats,
   days and usage limits. It is saved as a draft.
2. **Activate** it.
3. **New shared link**, or **Invite by email** (paste a list or add a CSV; you download the links).
   Links are stored only as hashes, so copy them when they are shown.
4. Send the link through the college. Follow claims under **Students**.

| Action | New claims | Students who already claimed |
|---|---|---|
| Pause, End, revoke a link | Stop | Keep their plan |
| Change days or limits | Use the new values | Unchanged, unless "Also use these limits" is ticked |
| Remove one student / every student | Unchanged | Go back to the free plan; the seat stays used |

The plan is 15 days by default. Default limits: 3 AI interviews, 15 job description analyses, 5 new
resumes, 100 AI requests, 1 live portfolio, 2 resume file imports a day, unlimited downloads.
Defaults are in `server/config/plans.js` (`PROMO_LIMIT_FIELDS`). A cap can never exceed the Pro
plan's own limit.

Monthly limits count from the day the student's plan starts. On a plan of 28 days or less they are
therefore totals for the whole plan, and the pages say so. On longer plans they reset every month.

## Google Cloud

Use the existing OAuth client. Under **APIs & Services > Credentials > (the web client) >
Authorized redirect URIs**, add:

- `https://api.smartnshine.in/api/offers/auth/callback`
- `http://localhost:5000/api/offers/auth/callback` for local work

On the consent screen, the app must be **External** and **In production**, or students outside your
own organisation cannot sign in. Only `openid`, `email` and `profile` are requested. If the college
restricts third-party apps, its Workspace admin has to allow this client ID.

## Environment

No new variables. The feature uses these, which must be set in production:

| Variable | Used for |
|---|---|
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google sign-in |
| `SERVER_URL` | Building the redirect URI (`https://api.smartnshine.in`) |
| `CLIENT_URL` | Invitation links and where students return (`https://smartnshine.in`) |
| `SESSION_SECRET` | Hashing email codes, and emails and IPs in the statistics |
| `JWT_SECRET` | Signing the student in |
| `EMAIL_USER`, `EMAIL_PASSWORD` | Only for campaigns that also email a code |

## Database

MongoDB must be a replica set (Atlas is), because claiming uses a transaction. Existing records are
not changed; all new fields on users and subscriptions are optional.

```bash
cd server
npm run migrate:promo                      # preview
npm run migrate:promo -- --apply --sggs    # create collections and indexes, add SGGS as a draft
npm run migrate:promo -- --down --apply    # undo; refused once anyone has claimed
```

New collections: `promocampaigns`, `promoinvitations`, `promoredemptions`, `promoevents` and
`promoauthtransactions` (sign-ins in progress, deleted automatically).

## Deploy

1. Add the redirect URI in Google Cloud.
2. Run the migration against production.
3. Deploy the server, then the website.
4. Create a one-seat test campaign and claim it with a real college account.
5. Activate the real campaign.

To stop everything quickly, pause the campaign. Rolling the code back leaves claimed plans as
ordinary Pro plans that still end on their date, but without the usage caps.

## API

Student endpoints, base `/api/offers`. Errors are `{ success: false, code, message }`.

| Endpoint | Body | Result |
|---|---|---|
| `POST /:slug/view` | `invite` | Campaign details, real seats left, state |
| `POST /:slug/sign-in` | form: `invite`, `challenge` | Sets a cookie, redirects to Google |
| `GET /auth/callback` | from Google | Redirects to `/offer/:slug#session=…` or `#error=…` |
| `POST /code/send` | `session`, `verifier` | Emails a 6-digit code |
| `POST /code/check` | `session`, `verifier`, `code` | Checks it |
| `POST /claim` | `session`, `verifier` | Claims the seat and signs the student in |

Admin endpoints, base `/api/admin/campaigns`, admin role required.

| Endpoint | Purpose |
|---|---|
| `GET /`, `POST /`, `GET /:id`, `PATCH /:id` | List, create, details with statistics, edit |
| `POST /:id/status` | `draft`, `active`, `paused` or `expired` |
| `POST /:id/shared-link` | New shared link; the previous one stops working |
| `GET /:id/invitations`, `POST /:id/invitations`, `DELETE /:id/invitations/:invitationId` | List, invite emails, revoke |
| `GET /:id/redemptions`, `GET /:id/redemptions/export` | Students, CSV |
| `POST /:id/redemptions/:redemptionId/extend`, `…/revoke` | Add days, remove one plan |
| `POST /:id/revoke-access` | Remove every plan; `confirm` must equal the campaign's slug |

## How it stays safe

- **Eligibility** comes only from the ID token Google signed: signature, issuer, audience, expiry,
  nonce, verified email, and both the email domain and Google's `hd` claim. `hd` matters because
  anyone can open a personal Google account on a college address.
- **Seats** are taken by one conditional update in the same transaction that creates the account,
  plan and redemption. Unique indexes stop the same student, email, Google account or seat number
  appearing twice, whatever the code does.
- **Sign-in** uses state, nonce and PKCE, and works once, in the browser that started it.
- **Invitation tokens** leave the address bar before any other script runs, and the Meta pixel does
  not load on `/offer`. They still appear in Vercel's own request log, as any link would.
- **Two-step verification** happens at Google if the student or college has it on. SmartNShine
  cannot see whether it was used and does not claim to. The optional email code confirms the mailbox
  again; it is not a second factor, because the same Google account opens that mailbox.
- **Linking** an existing password account removes the password. Sign-up never checked who owned the
  mailbox, so someone else could have set it. A login they already have can last up to 7 more days.

## Tests

`npm run test:promo` in `server/`. It starts a throwaway `mongod`, or uses `TEST_MONGODB_URI`.
Google's responses are signed with a test key, so the real verification code runs.
