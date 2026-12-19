# Majemu

Majemu is a Nigeria-first invoicing project for businesses that collect deposits and balance payments. This foundation uses TypeScript, Prisma ORM 7, and PostgreSQL, with Next.js dependencies for future application work. The Next.js pilot provides a plain onboarding and Majemu flow with a public waitlist.

## Local setup

Use Node.js 24 LTS, npm, and a PostgreSQL database. Create an empty database called `Majemu` in your local PostgreSQL instance or provision a development database with a hosted provider.

```powershell
Copy-Item .env.example .env
npm install
npm run db:validate
npm run db:migrate
```

Set `DATABASE_URL` in `.env` to your development connection string before running the migration. The example credentials are placeholders. URL-encode special characters in credentials and use the connection settings required by your database provider. Keep `.env` out of Git. Use a development database with permission to create Prisma's shadow database, or configure a separate shadow database through the Prisma configuration.

Run `npm run db:studio` to inspect data and `npm run typecheck` to check TypeScript. Prisma Client is generated during installation. Run `npx prisma generate` after changing the schema. Generated files are ignored by Git. Run `npm run dev` to open the default app locally, or `npm run build` to build it for production.

The initial PostgreSQL migration is in `prisma/migrations`. After changing the schema, create a new development migration with `npm run db:migrate -- --name describe_change`. In deployed environments, apply committed migrations with `npm run db:deploy`. Start the compiled app with `npm start`. Import the server-side `prisma` client from `@/lib/prisma` for database access.

## Data model

| Area | Models | Responsibility |
| --- | --- | --- |
| Accounts | User, Business, BusinessMember | Ownership and future staff roles |
| Catalog | Client, Item | Business-scoped customers and reusable products or services |
| Sales | Majemu, MajemuItem, MajemuEvent | Quotes, Majemus, line items, public links, snapshots, and history |
| Collections | PaymentAccount, Payment, WebhookLog | Payment attempts, confirmed amounts, and durable webhook records |
| Delivery | Reminder, Notification | Scheduled reminders and retryable notifications |
| Platform billing | Subscription | The business's own subscription to Majemu |

Majemu numbers are unique per business and document type. Composite foreign keys keep clients and items scoped to the Majemu's business, and keep an optional payment account scoped to the payment's Majemu. Populate both snapshots when issuing an Majemu so later edits to a profile do not change the issued document.

Money fields store integer minor units. For NGN, ₦25,000 is stored as 2,500,000 kobo. Quantities and percentage rates use decimals. Amounts stored as BigInt should be serialized as strings at JSON boundaries. Choose and apply one rounding policy in the Majemu calculator. Keep the Majemu currency fixed after issue. Catalog prices inherit the business currency. Treat VAT and withholding defaults as configurable business inputs and define how a recognized withholding credit affects the amount due before enabling that workflow.

## Installments, receipts, and recurring Majemus

| Feature | Schema | Integration contract |
| --- | --- | --- |
| Sender message | `Majemu.message` | Optional client-visible message, up to 500 characters. Available to any business account, including a solo freelancer. Keep it separate from payment terms and internal notes. |
| Payment schedule | `MajemuInstallment`, `PaymentAccount.checkoutScope`, `PaymentAllocation` | Convert percentages to exact minor-unit amounts at issue time and put any rounding remainder in the last installment. Validate that the schedule equals the Majemu total. Use due dates or seller release, and allocate a full-balance payment across the remaining installments. |
| Receipt and payment history | `PaymentReceipt`, `PaymentRefund` | Issue one receipt per confirmed payment, including manual payments. Persist the balance immediately after that payment and snapshot the terms and Majemu details. Record successful refunds separately so the original payment and receipt remain visible. |
| Link-open notification | `Majemu.firstViewedAt`, `MajemuEvent.VIEWED`, `Majemu.notifyOnFirstView` | Set the first-view timestamp and create the event in one conditional transaction. Use a visible browser signal to reduce preview traffic and a unique notification key to prevent duplicate alerts. |
| Email and WhatsApp | `Majemu.receiptChannels`, `Client.whatsappOptedInAt`, `Notification`, `Reminder` | Snapshot the chosen recipient at enqueue time. Only enqueue WhatsApp delivery for an opted-in number. Re-check the outstanding balance before a reminder is sent. |
| Monthly retainers | `RecurringMajemu`, `Majemu.recurringDate` | Clone the draft template into a fresh Majemu on each run. A unique series/date pair prevents duplicate Majemus when a job retries. Use the anchor day, clamped to the last day of shorter months. Pausing preserves the series and ending prevents future runs. Receipts follow confirmed payments on each occurrence. |
| PDF export | Majemu and receipt snapshots | Render documents on demand from the stored details and issued snapshots. |

The schema and migrations provide persistence. The Majemu renderer, scheduler, payment integration, and delivery workers are application-layer work. Keep issued installment schedules and receipt snapshots stable. Apply payments, allocations, refunds, balance changes and outbox records in transactions that serialize updates to the same Majemu.

## Verified onboarding and issued Majemus

Keep only a SHA-256 hash of each random email verification token. The verification API must match the token email to the user's current email, atomically consume an unexpired token, and set `User.emailVerifiedAt`. When an email changes, clear the verification timestamp and require verification again. Set `Business.workspaceType` and `Business.onboardingCompletedAt` after the verified owner completes the billing profile. These fields do not impose plan or Majemu limits.

When publishing an Majemu, save its issued business and client details, line items, amounts, currency, dates, terms, and installment schedule in `Majemu.issuedSnapshot`. Published Majemu readers and payment flows should use those issued details. The edit API must restrict post-issue changes to `Majemu.message`. In one transaction, lock the Majemu, save the previous text (including null when there was no message) and editor in `MajemuMessageEdit`, then update the current message. Allocate the next revision number while holding the lock and skip unchanged messages. Show message history in revision order under **Edited**, omitting internal editor identifiers from client responses. Existing Majemus without an issued snapshot need a legacy read strategy or a backfill from trustworthy records before applying the lock policy.

## Auth.js sign-in

The catch-all route at `/api/auth/[...nextauth]` delegates GET and POST to Auth.js. The root `auth.ts` configures Google and Apple and exports `auth()` for future protected routes. The Prisma adapter uses database-backed sessions.

1. Apply the migrations and generate Prisma Client.
2. Set `AUTH_SECRET` to a securely generated random secret. Set `AUTH_URL` to the application's origin in environments where the request origin cannot be inferred correctly.
3. Set both the ID and secret for each provider you want enabled. Register `/api/auth/callback/google` or `/api/auth/callback/apple` on the provider, using the application's origin. Apple requires a public HTTPS origin and a signed client secret.
4. Start Next.js and visit `/api/auth/signin` to try Auth.js's built-in sign-in screen. `GET /api/auth/providers` returns the configured providers.

The Prisma schema exposes `User`, `Account`, `Session`, and `VerificationToken`. `User.emailVerified` maps to the existing database column. `EmailVerificationToken` remains separate for application signup and verification. Email/password signup is available. Provider linking for existing accounts is a future route. Email-based automatic account linking is disabled.

## Email signup and account recovery

Apply the new migration and configure `AUTH_URL`, `RESEND_API_KEY`, and `AUTH_EMAIL_FROM` with a verified sender. These endpoints accept JSON:

| Endpoint | Fields | Behavior |
| --- | --- | --- |
| `POST /api/auth/login` | `email`, `password` | Signs in a verified password account and sets the Auth.js session cookie. |
| `POST /api/auth/signup` | `name`, `email`, `password` | Creates an unverified account and emails a six-digit verification code. Repeating signup can resend a code without replacing a password. |
| `POST /api/auth/verify-email` | `email`, `code`, `password` | Verifies the email using the six-digit code and account password. Send the code as a string so leading zeroes survive. |
| `POST /api/auth/forgot-password` | `email` | Returns a generic response and requests a reset email for eligible accounts. |
| `POST /api/auth/reset-password` | `token`, `password` | Changes the password, consumes the token, and invalidates active database sessions. |

Verification codes expire in 10 minutes, allow five failed attempts, and are replaced on resend. Set `AUTH_SECRET` to protect stored code digests. The password-reset email links to the future `/reset-password` page. For API-only testing, read the code or reset token from a test email and submit it as JSON. Delivery runs through Next.js `after()` and uses a per-account cooldown. Use a per-IP rate limit before public deployment.

## Workspace onboarding and roles

Workspace routes require an Auth.js session and a verified email. After a Google or Apple sign-in, a provider-verified email is recorded only when it matches the email on the user's Majemu account.

| Endpoint | Access | Behavior |
| --- | --- | --- |
| `GET /api/workspaces` | Verified user | Lists workspaces the user owns or belongs to and their role in each. |
| `POST /api/workspaces` | Verified user | Creates a workspace with a name, billing address, and `FREELANCER` or `ORGANIZATION` type. Optional fields are `logoUrl` and `taxId`. Each successful request creates a new workspace. |
| `GET /api/workspaces/:workspaceId` | Owner, admin, staff | Reads the billing profile. |
| `PATCH /api/workspaces/:workspaceId` | Owner, admin | Updates billing profile fields. |
| `GET /api/workspaces/:workspaceId/members` | Owner, admin | Lists workspace members. |
| `PUT /api/workspaces/:workspaceId/members` | Owner | Adds an existing verified Majemu account by `email` or changes its `role` to `ADMIN` or `STAFF`. |
| `DELETE /api/workspaces/:workspaceId/members/:userId` | Owner | Removes a staff or admin membership. |

Admins are scoped to a workspace. They cannot assign roles or change workspace ownership. Member provisioning attaches an already verified user to the workspace, and email invitations are a separate feature.

## Clients, catalog, and Majemu drafts

All routes below are under `/api/workspaces/:workspaceId`. Staff can read these resources. Owners and admins can create, update, and remove them where supported.

| Route | Methods | Behavior |
| --- | --- | --- |
| `/clients` and `/clients/:clientId` | GET, POST on collection, PATCH and DELETE on detail | Manage customer records. A record referenced by an Majemu or quote cannot be deleted. Changing a WhatsApp number clears the previous opt-in. |
| `/items` and `/items/:itemId` | GET, POST on collection, PATCH and DELETE on detail | Manage reusable products or services with a unit price and optional tax rate. |
| `/Majemu-style` | GET, PUT | Save workspace defaults for layout, brand color, and logo. PUT replaces the overrides. Send JSON `null` to reset them. |
| `/Majemus` and `/Majemus/:MajemuId` | GET, POST on collection, PUT on detail | Create and replace Majemu or quote drafts. A PUT sends the full draft and replaces its lines and installment schedule together. Issued documents cannot be replaced here. |

For draft creation, send `clientId`, `issueDate` (YYYY-MM-DD), and `items`. Majemu generates the document number in PostgreSQL when the draft is saved. Updates keep that number. For each line, send `qty` and either a saved `itemId` or a `description` and `unitPrice`. Prices and fixed discounts are integer minor-unit strings, for example `"10000"` for ₦100. Alternatively send `discountBasisPoints` for a percentage discount. Quantities and tax percentages are decimal strings. The server calculates line totals, apportions discounts before VAT, and rounds each line to minor units. Withholding deductions are outside this draft flow.

Use optional `installments` entries with `title`, `basisPoints`, and an optional `dueDate` or `requiresRelease`. For a 20/50/30 schedule, send 2000, 5000, and 3000 basis points. Use optional `style` to override `layout` (`CLASSIC`, `MODERN`, or `MINIMAL`), `brandColor` (hex), or `logoUrl` (HTTPS). The draft response includes the resolved style. Publishing captures the resolved style in the issued snapshot.

Email callers use `sendEmail` from `@/lib/email`. Set `EMAIL_PROVIDER=resend` with the existing Resend key and sender. A future ZeptoMail implementation can be selected there without changing verification and password-reset calls.

## Publishing and public Majemu links

| Endpoint | Behavior |
| --- | --- |
| `POST /api/workspaces/:workspaceId/Majemus/:MajemuId/publish` | Owner or admin publishes the draft and receives `publicPath`. Retrying returns the same share link. |
| `GET /api/public/Majemus/:token` | Reads the issued Majemu or quote without an account. Returns the frozen client-facing details and style, current balance, and message history. The response is uncached. |
| `PATCH /api/workspaces/:workspaceId/Majemus/:MajemuId/message` | Owner or admin replaces only the short message. Send `{"message":null}` to clear it. Each change records the previous wording. |
| `POST /api/workspaces/:workspaceId/Majemus/:MajemuId/installments/:installmentId/release` | Owner or admin releases a manual installment on an outstanding Majemu. Its release time appears on the share link. |
| `POST /api/public/Majemus/:token/open` | The future client page calls this once it is visible. The API records the first report and queues an email alert to the owner if enabled. GET requests never count as opens. |

The publish endpoint returns a relative API path that can be resolved against the deployment origin. Publishing makes the snapshot shareable. It does not send an Majemu email. Anyone with the link can access the public snapshot, so treat it as private when sharing. Existing issued records without a valid snapshot need a backfill before they can be shared. The pilot exposes a public Majemu page and printable receipt. Custom PDF rendering remains a separate feature.

## Direct bank transfers and receipts

Majemu displays the workspace's own receiving account. The client transfers in their bank app, includes the unique Majemu reference as narration, and reports the transfer. No funds pass through Majemu or a gateway's collection account.

| Endpoint | Behavior |
| --- | --- |
| `GET /api/workspaces/:workspaceId/bank-transfer` and `PUT /api/workspaces/:workspaceId/bank-transfer` | Owner reads or sets `bankCode`, `bankName`, `accountNumber`, and `accountName`. Sending `null` disables instructions on future Majemus. Publishing freezes the receiving details; changes apply to future Majemus. |
| `POST /api/public/Majemus/:token/checkout` | Send `scope` as `NEXT_INSTALLMENT` or `FULL_BALANCE`. Returns the correct amount, the receiving account, and an `MJM-…` transfer reference. |
| `POST /api/public/Majemus/:token/checkout/report` | Send the `reference` to mark a transfer as reported. Reports alone never change the Majemu balance. Send `check: true` to check for a matching bank credit. The button and scheduled job share the same two-minute per-transfer cooldown. |
| `POST /api/workspaces/:workspaceId/bank-transfer/connect` | Owner exchanges a consent code from the Mono Connect widget. The workspace bank code and account number must match the linked account. |
| `GET /api/workspaces/:workspaceId/Majemus/:MajemuId/payments` | Lists posted payments and direct-transfer attempts. |
| `POST /api/workspaces/:workspaceId/Majemus/:MajemuId/payments` | Owner or admin records a bank credit after checking the receiving account. Send a UUID `requestId`, minor-unit string `amount`, `method`, and optional ISO `paidAt`. To confirm a reported transfer, also send its `transferReference` and the receiving bank's `bankTransactionReference`. |
| `GET /api/public/Majemus/:token/receipts/:receiptId` | Returns the receipt and the balance at the time of payment. |

Set `MONO_SECRET_KEY` to enable read-only verification. The scheduled job examines reported transfers on linked accounts and confirms only a matching inbound credit with the expected amount, a single exact narration reference, and a date after the instructions were created. Missing references, stale feeds, unmatched accounts, and ambiguous credits stay pending for merchant review. The pilot includes the Mono Connect widget. Live bank timing tests are pending. Older Majemus without a bank snapshot still support offline recording. Historical Paystack migrations and database records remain available for audit.

## Delivery, reminders, and monthly Majemus

| Endpoint | Behavior |
| --- | --- |
| `GET /api/workspaces/:workspaceId/Majemus/:MajemuId/reminders`, `POST /api/workspaces/:workspaceId/Majemus/:MajemuId/reminders` | List or schedule an email reminder with ISO `scheduledAt` and optional `installmentId`. The worker checks the current balance again before sending. |
| `GET /api/workspaces/:workspaceId/recurring-Majemus`, `POST /api/workspaces/:workspaceId/recurring-Majemus` | List or create a monthly schedule with a draft `templateId` and date-only `nextIssueDate`. The client needs an email. |
| `PATCH /api/workspaces/:workspaceId/recurring-Majemus/:scheduleId` | Manage a schedule using `action` of `PAUSE`, `RESUME`, `SKIP`, or `END`. |
| `POST /api/internal/Majemu-jobs` | Runs bank verification, monthly generation, reminder queueing, and Resend email delivery. Send `Authorization: Bearer <Majemu_JOBS_SECRET>`. |

Set a random `Majemu_JOBS_SECRET` of at least 32 characters. Configure your hosting scheduler to call the internal route regularly. The route does not register a schedule. Monthly runs use Lagos calendar dates and clamp the original billing day to shorter months. Jobs publish each occurrence once and queue its email in the same transaction. Receipts, open alerts, and reminders are delivered through Resend with retries and idempotency keys. WhatsApp jobs remain queued until a WhatsApp sender is configured and implemented.

## Local pilot frontend and waitlist

Run the app and open `/` for the public waitlist, `/login` for sign-in, or `/pilot` to create a workspace and publish a test Majemu. A published Majemu opens at `/Majemu/:token`. The client can view the balance and schedule, get direct-transfer instructions, report a transfer, and view receipts. The Majemu and receipt support browser printing or saving as PDF. The pilot draft form lets you add line items, set a fixed or percentage discount, and enter any installment percentages that total 100%. Payment terms are optional and can explain timing or conditions beyond the due date and schedule.

Set `NEXT_PUBLIC_MONO_PUBLIC_KEY` with its matching `MONO_SECRET_KEY`. Only the public key is bundled into the browser. Link a sandbox account from the pilot workspace before trying bank verification. When Mono is still loading the account details, use **Check connection** to resume the existing exchange. Configure Resend's verified sender to email real recipients. In local testing, Resend's documented `onboarding@resend.dev` and `delivered@resend.dev` pair can validate the key without sending to a real customer.

The waitlist collects name, email, country of use, business type, and intended use. Submissions are kept in `WaitlistEntry` and duplicate emails keep the original submission. Review entries using `npm run db:studio`. The waitlist provides no public list or automatic confirmation email.

## Beta pilot

Password sign-in requires `AUTH_URL` and `AUTH_SECRET`. The login route issues the same database-backed session cookie as Auth.js, so `/api/auth/session`, sign-out, and workspace permissions work for both password and social sessions. Password reset revokes those sessions. The login route allows ten attempts per email per 15-minute window. Configure an ingress rate limit for auth endpoints before exposing the beta publicly.

For a live pilot, apply all migrations, configure the production HTTPS origin, set `MONO_SECRET_KEY`, and use a verified Resend sender with `RESEND_API_KEY` and `AUTH_EMAIL_FROM`. Configure `Majemu_JOBS_SECRET` and have the hosting scheduler send an authenticated POST to `/api/internal/Majemu-jobs`. Keep provider and scheduler secrets on the server.

Using consenting test accounts, verify one complete flow from signup and email verification through workspace setup, Majemu publication, a small transfer to the seller's existing account, recorded confirmation, and receipt delivery. Repeat it for the banks and transfer portals used by your first sellers. Record whether the Majemu reference survives and how long the credit takes to appear. The current worker reads available transaction data. If a transfer cannot be matched, test seller confirmation from the bank statement. Also test a fully paid Majemu with a due reminder and a recurring schedule with repeated job calls.

## Launch scope

Launch with NGN Majemus and plan for three months with no platform fee. Whether that window is shared across the launch or starts when each business signs up remains a product decision. The schema reserves subscription records for paid plans. It does not enforce trial dates or charge fees. Payment processor fees, if applicable, should be disclosed separately.

The first end-to-end acceptance flow is an NGN Majemu with a deposit and a final payment on the same link. Confirm that replaying the webhook leaves the balance unchanged, that simultaneous payments are both reflected, and that a notification failure cannot roll back a confirmed payment.

For the product, audience, marketing, and launch planning, see [PRODUCT_SCOPE.md](./PRODUCT_SCOPE.md).

See the [Next.js App Router docs](https://nextjs.org/docs/app) and the [Prisma ORM 7 PostgreSQL guide](https://www.prisma.io/docs/v7/prisma-orm/quickstart/postgresql).


## Expenses and cash flow

Routes are scoped to `/api/workspaces/:workspaceId`. Amounts are strings in minor units, and expense dates are `YYYY-MM-DD`.

| Route | Access | Purpose |
| --- | --- | --- |
| `POST /expenses` | Owner, admin, or staff granted permission | Record `amount`, `incurredOn`, `vendor`, `category`, optional `notes` and `MajemuId`. Currency comes from the workspace. |
| `GET /expenses?MajemuId=&cursor=` | Owner or admin | List active expenses, optionally linked to a particular Majemu. Follow `nextCursor` for more results. |
| `GET /expenses/:expenseId`, `PUT /expenses/:expenseId`, `DELETE /expenses/:expenseId` | Owner or admin | Read, replace, or void an expense. Voiding keeps the record and its audit fields. |
| `GET /expenses/:expenseId/history` | Owner or admin | View expense creation, edits, and voiding with actor and timestamp. Use the returned `nextCursor` for older entries. |
| `GET /expenses/:expenseId/receipt` | Owner or admin | Download the private receipt. Expense details include its content type and size when attached. |
| `PUT /expenses/:expenseId/receipt` | Owner or admin | Attach or replace a receipt on an active expense. Send the raw file with its Content-Type. Supports PDF, JPEG, and PNG up to 5 MiB. |
| `DELETE /expenses/:expenseId/receipt` | Owner or admin | Remove the receipt from an active expense. |
| `PUT /members/:userId/expense-permission` | Owner | Set `canRecordExpenses` for an existing staff member. The permission allows creation only. |
| `GET /finances?month=YYYY-MM` | Owner or admin | Confirmed payments, succeeded refunds, recorded expenses, and net cash flow grouped by currency. Outstanding Majemus are a current snapshot separate from the month's cash flow. |
| `GET /finances/activity?month=YYYY-MM` | Owner or admin | List confirmed payments, succeeded refunds, and active expenses. Optional filters include `type` (PAYMENT, REFUND, or EXPENSE), `currency`, `limit` (1–100, default 25), and `cursor` (the previous page’s `nextCursor`). Keep filters fixed across pages. |
| `GET /finances/export?month=YYYY-MM` | Owner or admin | Download the month's individual payment, refund, and expense records as CSV. |

Send an optional `Idempotency-Key` header when creating an expense. Generate a new key for each expense and reuse it on retries. The first request returns `201`, a matching repeat returns `200` with the original expense ID, and a repeat with different details returns `409`. Keys are scoped to the workspace and submitting user.

Reports default to the current month in Africa/Lagos. Voided expenses are excluded. Majemus and quotes alone do not add to cash flow.

