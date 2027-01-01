# Majemu

Majemu is a Nigeria-first invoicing project for businesses that collect deposits and balance payments. This foundation uses TypeScript, Prisma ORM 7, and PostgreSQL, with Next.js dependencies for future application work. The Next.js app has the public site with a waitlist, the sign-in pages and the dashboard.

## Local setup

Use Node.js 24 LTS, npm, and a PostgreSQL database. Create an empty database called `Majemu` in your local PostgreSQL instance or provision a development database with a hosted provider.

```powershell
Copy-Item .env.example .env
npm install
npm run db:validate
npm run db:migrate
```

Set `DATABASE_URL` in `.env` to your development connection string before running the migration. The example credentials are placeholders. URL-encode special characters in credentials and use the connection settings required by your database provider. Keep `.env` out of Git. Use a development database with permission to create Prisma's shadow database, or configure a separate shadow database through the Prisma configuration.

Run `npm run db:studio` to inspect data and `npm run typecheck` to check TypeScript. Run `npm test` for the payment tests, with `TEST_DATABASE_URL` set to a disposable, migrated PostgreSQL database. Prisma Client is generated during installation. Run `npx prisma generate` after changing the schema. Generated files are ignored by Git. Run `npm run dev` to open the default app locally, or `npm run build` to build it for production.

The initial PostgreSQL migration is in `prisma/migrations`. After changing the schema, create a new development migration with `npm run db:migrate -- --name describe_change`. In deployed environments, apply committed migrations with `npm run db:deploy`. Start the compiled app with `npm start`. Import the server-side `prisma` client from `@/lib/prisma` for database access.

## Data model

| Area | Models | Responsibility |
| --- | --- | --- |
| Accounts | User, Business, BusinessMember | Ownership and future staff roles |
| Catalog | Client, Item | Business-scoped customers and reusable products or services |
| Sales | Invoice, InvoiceItem, InvoiceEvent | Quotes, invoices, line items, public links, snapshots, and history |
| Collections | PaymentAccount, Payment, WebhookLog | Payment attempts, confirmed amounts, and durable webhook records |
| Delivery | Reminder, Notification | Scheduled reminders and retryable notifications |
| Platform billing | Subscription | The business's own subscription to Majemu |

Invoice numbers are unique per business and document type. Composite foreign keys keep clients and items scoped to the invoice's business, and keep an optional payment account scoped to the payment's invoice. Populate both snapshots when issuing an invoice so later edits to a profile do not change the issued document.

Money fields store integer minor units. For NGN, ₦25,000 is stored as 2,500,000 kobo. Quantities and percentage rates use decimals. Amounts stored as BigInt should be serialized as strings at JSON boundaries. Choose and apply one rounding policy in the invoice calculator. Keep the invoice currency fixed after issue. Catalog prices inherit the business currency. Treat VAT and withholding defaults as configurable business inputs and define how a recognized withholding credit affects the amount due before enabling that workflow.

## Installments, receipts, and recurring invoices

| Feature | Schema | Integration contract |
| --- | --- | --- |
| Sender message | `Invoice.message` | Optional client-visible message, up to 500 characters. Available to any business account, including a solo freelancer. Keep it separate from payment terms and internal notes. |
| Payment schedule | `InvoiceInstallment`, `PaymentAccount.checkoutScope`, `PaymentAllocation` | Convert percentages to exact minor-unit amounts at issue time and put any rounding remainder in the last installment. Validate that the schedule equals the invoice total. Use due dates or seller release, and allocate a full-balance payment across the remaining installments. |
| Receipt and payment history | `PaymentReceipt`, `PaymentRefund` | Issue one receipt per confirmed payment, including manual payments. Persist the balance immediately after that payment and snapshot the terms and invoice details. Record successful refunds separately so the original payment and receipt remain visible. |
| Link-open notification | `Invoice.firstViewedAt`, `InvoiceEvent.VIEWED`, `Invoice.notifyOnFirstView` | Set the first-view timestamp and create the event in one conditional transaction. Use a visible browser signal to reduce preview traffic and a unique notification key to prevent duplicate alerts. |
| Email and WhatsApp | `Invoice.receiptChannels`, `Client.whatsappOptedInAt`, `Notification`, `Reminder` | Snapshot the chosen recipient at enqueue time. Only enqueue WhatsApp delivery for an opted-in number. Re-check the outstanding balance before a reminder is sent. |
| Automatic reminders | `Invoice.reminderDaysBefore`, `Reminder` | Days before each due date to email the client, such as `[2, 1]` for two days and one day before. Empty means none. Publishing creates the `Reminder` rows, and each new monthly invoice copies the setting from its template. |
| Monthly retainers | `RecurringInvoice`, `Invoice.recurringDate` | Clone the draft template into a fresh invoice on each run. A unique series/date pair prevents duplicate invoices when a job retries. Use the anchor day, clamped to the last day of shorter months. Pausing preserves the series and ending prevents future runs. Receipts follow confirmed payments on each occurrence. |
| PDF export | Invoice and receipt snapshots | Render documents on demand from the stored details and issued snapshots. |

The schema and migrations provide persistence. The invoice renderer, scheduler, payment integration, and delivery workers are application-layer work. Keep issued installment schedules and receipt snapshots stable. Apply payments, allocations, refunds, balance changes and outbox records in transactions that serialize updates to the same invoice.

## Verified onboarding and issued invoices

Keep only a SHA-256 hash of each random email verification token. The verification API must match the token email to the user's current email, atomically consume an unexpired token, and set `User.emailVerifiedAt`. When an email changes, clear the verification timestamp and require verification again. Set `Business.workspaceType` and `Business.onboardingCompletedAt` after the verified owner completes the billing profile. These fields do not impose plan or invoice limits.

When publishing an invoice, save its issued business and client details, line items, amounts, currency, dates, terms, and installment schedule in `Invoice.issuedSnapshot`. Published invoice readers and payment flows should use those issued details. The edit API must restrict post-issue changes to `Invoice.message`. In one transaction, lock the invoice, save the previous text (including null when there was no message) and editor in `InvoiceMessageEdit`, then update the current message. Allocate the next revision number while holding the lock and skip unchanged messages. Show message history in revision order under **Edited**, omitting internal editor identifiers from client responses. Existing invoices without an issued snapshot need a legacy read strategy or a backfill from trustworthy records before applying the lock policy.

## Auth.js sign-in

The catch-all route at `/api/auth/[...nextauth]` delegates GET and POST to Auth.js. The root `auth.ts` configures Google and Apple and exports `auth()` for future protected routes. The Prisma adapter uses database-backed sessions.

1. Apply the migrations and generate Prisma Client.
2. Set `AUTH_SECRET` to a securely generated random secret. Set `AUTH_URL` to the application's origin in environments where the request origin cannot be inferred correctly.
3. Set both the ID and secret for each provider you want enabled. Register `/api/auth/callback/google` or `/api/auth/callback/apple` on the provider, using the application's origin. Apple requires a public HTTPS origin and a signed client secret.
4. Start Next.js and visit `/desk/enter`. The Google and Apple buttons appear once their keys are set. `GET /api/auth/providers` returns the configured providers.

The Prisma schema exposes `User`, `Account`, `Session`, and `VerificationToken`. `User.emailVerified` maps to the existing database column. `EmailVerificationToken` remains separate for application signup and verification. Email/password signup is available. Provider linking for existing accounts is a future route. Email-based automatic account linking is disabled.

## Email signup and account recovery

Apply the new migration and configure `AUTH_URL`, `RESEND_API_KEY`, and `AUTH_EMAIL_FROM` with a verified sender. These endpoints accept JSON:

| Endpoint | Fields | Behavior |
| --- | --- | --- |
| `POST /api/auth/login` | `email`, `password` | Signs in a verified password account and sets the Auth.js session cookie. |
| `POST /api/auth/signup` | `name`, `email`, `password` | Creates an unverified account and emails a six-digit verification code. Repeating signup can resend a code without replacing a password. |
| `POST /api/auth/verify-email` | `email`, `code`, `password` | Verifies the email using the six-digit code and account password. Send the code as a string so leading zeroes survive. |
| `POST /api/auth/forgot-password` | `email` | Returns a generic response and requests a reset email for eligible accounts. Someone who only signs in with Google or Apple gets an email that says so. |
| `POST /api/auth/reset-password` | `token`, `password` | Changes the password, consumes the token, and invalidates active database sessions. |

Verification codes expire in 10 minutes, allow five failed attempts, and are replaced on resend. Set `AUTH_SECRET` to protect stored code digests. The password-reset email links to `/desk/renew`. For API-only testing, read the code or reset token from a test email and submit it as JSON. Delivery runs through Next.js `after()` and uses a per-account cooldown. Use a per-IP rate limit before public deployment.

## Workspace onboarding and roles

Workspace routes require an Auth.js session and a verified email. After a Google or Apple sign-in, a provider-verified email is recorded only when it matches the email on the user's Majemu account.

| Endpoint | Access | Behavior |
| --- | --- | --- |
| `GET /api/workspaces` | Verified user | Lists workspaces the user owns or belongs to and their role in each. |
| `POST /api/workspaces` | Verified user | Creates a workspace with a name, billing address, and `FREELANCER` or `ORGANIZATION` type. Optional fields are `logoUrl` and `taxId`. Each successful request creates a new workspace. |
| `GET /api/workspaces/:workspaceId` | Owner, admin, staff | Reads the billing profile. |
| `PATCH /api/workspaces/:workspaceId` | Owner, admin | Updates billing profile fields. |
| `GET /api/workspaces/:workspaceId/members` | Owner, admin | Lists workspace members. |
| `PUT /api/workspaces/:workspaceId/members` | Owner | Adds a verified Majemu account by `email`, or changes its `role` to `ADMIN` or `STAFF`. An email without one gets an invite, up to 20 a day. |
| `DELETE /api/workspaces/:workspaceId/members/invites/:inviteId` | Owner | Cancels an invite that nobody has used. |
| `POST /api/workspaces/:workspaceId/logo` | Owner, admin | Keeps a PNG or JPEG of up to 1 MB and returns its `logoUrl`. Save that with `PATCH`. |
| `PATCH /api/account` | Verified user | Changes the person's own `name`. |
| `DELETE /api/workspaces/:workspaceId/members/:userId` | Owner | Removes a staff or admin membership. |

Admins are scoped to a workspace. They cannot assign roles or change workspace ownership. An invite waits in `TeamInvite` and becomes a membership when that email is confirmed. Logos are kept in `BusinessLogo` and served from `/api/public/logos/:id`. Old ones stay, because invoices that were already shared still show them.

## Clients, catalog, and invoice drafts

All routes below are under `/api/workspaces/:workspaceId`. Staff can read these resources. Owners and admins can create, update, and remove them where supported.

| Route | Methods | Behavior |
| --- | --- | --- |
| `/clients` and `/clients/:clientId` | GET, POST on collection, PATCH and DELETE on detail | Manage customer records. A record referenced by an invoice or quote cannot be deleted. Changing a WhatsApp number clears the previous opt-in. |
| `/items` and `/items/:itemId` | GET, POST on collection, PATCH and DELETE on detail | Manage reusable products or services with a unit price and optional tax rate. |
| `/invoice-style` | GET, PUT | Save workspace defaults for layout, brand color, and logo. PUT replaces the overrides. Send JSON `null` to reset them. |
| `/invoices` and `/invoices/:invoiceId` | GET, POST on collection, PUT on detail | Create and replace invoice or quote drafts. A PUT sends the full draft and replaces its lines and installment schedule together. Issued documents cannot be replaced here. |

For draft creation, send `clientId`, `issueDate` (YYYY-MM-DD), and `items`. Majemu generates the document number in PostgreSQL when the draft is saved. Updates keep that number. For each line, send `qty` and either a saved `itemId` or a `description` and `unitPrice`. Prices and fixed discounts are integer minor-unit strings, for example `"10000"` for ₦100. Alternatively send `discountBasisPoints` for a percentage discount. Quantities and tax percentages are decimal strings. The server calculates line totals, apportions discounts before VAT, and rounds each line to minor units. Withholding deductions are outside this draft flow.

Use optional `installments` entries with `title`, `basisPoints`, and an optional `dueDate` or `requiresRelease`. For a 20/50/30 schedule, send 2000, 5000, and 3000 basis points. Use optional `style` to override `layout` (`CLASSIC`, `MODERN`, or `MINIMAL`), `brandColor` (hex), or `logoUrl` (HTTPS). The draft response includes the resolved style. Publishing captures the resolved style in the issued snapshot.

Use optional `reminderDaysBefore` to email the client before each payment is due. Send up to five whole numbers from 1 to 30, for example `[2, 1]`. It needs a due date on the invoice or on an installment, and it defaults to none, so a screen that wants reminders on must send the days. Publishing schedules them for 9 AM Lagos time. When installments have due dates, each one gets its own reminders. Otherwise they follow the invoice due date. Installments that need seller release are skipped, days that have already passed are skipped, and two installments that share a reminder day get one email. A client without an email gets none.

Email callers use `sendEmail` from `@/lib/email`. Set `EMAIL_PROVIDER=resend` with the existing Resend key and sender. A future ZeptoMail implementation can be selected there without changing verification and password-reset calls.

## Publishing and public invoice links

| Endpoint | Behavior |
| --- | --- |
| `POST /api/workspaces/:workspaceId/invoices/:invoiceId/publish` | Owner or admin publishes the draft and receives `publicPath`. Retrying returns the same share link. |
| `GET /api/public/invoices/:token` | Reads the issued invoice or quote without an account. Returns the frozen client-facing details and style, current balance, and message history. The response is uncached. |
| `PATCH /api/workspaces/:workspaceId/invoices/:invoiceId/message` | Owner or admin replaces only the short message. Send `{"message":null}` to clear it. Each change records the previous wording. |
| `POST /api/workspaces/:workspaceId/invoices/:invoiceId/installments/:installmentId/release` | Owner or admin releases a manual installment on an outstanding invoice. Its release time appears on the share link. |
| `POST /api/public/invoices/:token/open` | The future client page calls this once it is visible. The API records the first report and queues an email alert to the owner if enabled. GET requests never count as opens. |

The publish endpoint returns a relative API path that can be resolved against the deployment origin. Publishing makes the snapshot shareable. It does not send an invoice email. Anyone with the link can access the public snapshot, so treat it as private when sharing. Existing issued records without a valid snapshot need a backfill before they can be shared. The app has a public invoice page and printable receipt. Custom PDF rendering remains a separate feature.

## Direct bank transfers and receipts

Majemu displays the workspace's own receiving account. The client transfers in their bank app, includes the unique invoice reference as narration, and reports the transfer. No funds pass through Majemu or a gateway's collection account.

| Endpoint | Behavior |
| --- | --- |
| `GET /api/workspaces/:workspaceId/bank-transfer` and `PUT /api/workspaces/:workspaceId/bank-transfer` | Owner reads or sets `bankCode`, `bankName`, `accountNumber`, and `accountName`. Sending `null` disables instructions on future invoices. Publishing freezes the receiving details; changes apply to future invoices. |
| `POST /api/public/invoices/:token/checkout` | Send `scope` as `NEXT_INSTALLMENT` or `FULL_BALANCE`. Returns the correct amount, the receiving account, and an `MJM-…` transfer reference. |
| `POST /api/public/invoices/:token/checkout/report` | Send the `reference` to mark a transfer as reported. Reports alone never change the invoice balance. Send `check: true` to check for a matching bank credit. The button and scheduled job share the same two-minute per-transfer cooldown. |
| `POST /api/workspaces/:workspaceId/bank-transfer/connect` | Owner exchanges a consent code from the Mono Connect widget. The workspace bank code and account number must match the linked account. |
| `GET /api/workspaces/:workspaceId/invoices/:invoiceId/payments` | Lists posted payments and direct-transfer attempts. |
| `POST /api/workspaces/:workspaceId/invoices/:invoiceId/payments` | Owner or admin records a bank credit after checking the receiving account. Send a UUID `requestId`, minor-unit string `amount`, `method`, and optional ISO `paidAt`. To confirm a client's transfer, also send its `transferReference`, and optionally the receiving bank's `bankTransactionReference`. A `409` with `code: "POSSIBLE_DUPLICATE"` means the amount matches an open or recorded transfer. Send `transferReference` if it is the same payment, or `separatePayment: true` if it is not. |
| `POST /api/workspaces/:workspaceId/invoices/:invoiceId/payments/review` | Owner or admin answers for a transfer the bank check held because it may already be recorded. Send `transferReference` and `samePayment`. The balance changes only when `samePayment` is `false`. |
| `POST /api/workspaces/:workspaceId/invoices/:invoiceId/payments/missing` | Owner or admin says that a reported transfer never came. Send its `transferReference`. The same reference opens again, so the client can report it again and a late payment can still be recorded. |
| `POST /api/workspaces/:workspaceId/invoices/:invoiceId/refunds` | Owner or admin records money they sent back. Send a UUID `requestId`, the `paymentId`, a minor-unit string `amount`, and optional ISO `refundedAt` and `reason`. No money moves. The invoice's balance stays the same, and the refund counts as money out. |
| `GET /api/public/invoices/:token/receipts/:receiptId` | Returns the receipt and the balance at the time of payment. |

Set `MONO_SECRET_KEY` to enable read-only verification. The scheduled job examines reported transfers on linked accounts and confirms only a matching inbound credit with the expected amount, a single exact narration reference, and a date after the instructions were created. Missing references, stale feeds, unmatched accounts, and ambiguous credits stay pending for merchant review. A credit that may repeat a payment recorded by hand is held in the `REVIEW` state until the seller answers. The bank account page includes the Mono Connect widget. Live bank timing tests are pending. Older invoices without a bank snapshot still support offline recording. Historical Paystack migrations and database records remain available for audit.

## Delivery, reminders, and monthly invoices

| Endpoint | Behavior |
| --- | --- |
| `GET /api/workspaces/:workspaceId/invoices/:invoiceId/reminders`, `POST /api/workspaces/:workspaceId/invoices/:invoiceId/reminders` | List or schedule an email reminder with ISO `scheduledAt` and optional `installmentId`. The worker checks the current balance again before sending, so a payment that has been made gets no reminder. Use this for one extra reminder. The regular ones come from `reminderDaysBefore`. |
| `GET /api/workspaces/:workspaceId/recurring-invoices`, `POST /api/workspaces/:workspaceId/recurring-invoices` | List or create a monthly schedule with a draft `templateId` and date-only `nextIssueDate`. The client needs an email. |
| `PATCH /api/workspaces/:workspaceId/recurring-invoices/:scheduleId` | Manage a schedule using `action` of `PAUSE`, `RESUME`, `SKIP`, or `END`. |
| `POST /api/internal/invoice-jobs` | Runs bank verification, monthly generation, reminder queueing, Resend email delivery, and campaigns. Send `Authorization: Bearer <INVOICE_JOBS_SECRET>`. |

Set a random `INVOICE_JOBS_SECRET` of at least 32 characters. Configure your hosting scheduler to call the internal route regularly. The route does not register a schedule. Monthly runs use Lagos calendar dates and clamp the original billing day to shorter months. Due dates move with the issue date, and reminders are scheduled again for each month until the schedule is paused or ended. Jobs publish each occurrence once and queue its email in the same transaction. Receipts, open alerts, and reminders are delivered through Resend with retries and idempotency keys. The owner also gets an email when a client reports a transfer, and when the bank check confirms one or needs an answer about it. Each run sends up to 100 emails. When Resend answers that its limit is reached, the rest wait 15 minutes and keep their tries. Replies to every email go to `email` in `lib/company.ts`. WhatsApp jobs remain queued until a WhatsApp sender is configured and implemented.

## Dashboard and waitlist

Run the app and open `/` for the public waitlist, or `/desk` to sign in, name a business and share an invoice. A published invoice opens at `/invoice/:token`. The client can view the balance and schedule, get direct-transfer instructions, report a transfer, and view receipts. The invoice and receipt support browser printing or saving as PDF. The invoice editor lets you add line items, set a fixed or percentage discount, and enter any installment percentages that total 100%. Payment terms are optional and can explain timing or conditions beyond the due date and schedule.

The dashboard pages are in the `app/(dash)` route group, their components are in `components/dash`, and their styles are in `app/(dash)/dash.css`. The pages read through `lib/dash/data.ts`, and every change goes through the `/api/workspaces` routes, which check permissions again. The open business and the folded sidebar are kept in two cookies that only `/desk` receives. Owners and admins see everything except that only the owner sees the bank account and changes the team. Staff see invoices, quotes, clients and items, and can add expenses when the owner allows it.

`POST /api/workspaces/:workspaceId/invoices/:invoiceId/cancel` closes a draft, invoice or quote that has no payments, or whose payments were all refunded. The shared link stops working and waiting reminders are canceled. It answers 409 when there is a payment that wasn't refunded, when the client has reported a transfer, or when the draft is the template of a monthly invoice.

Set `NEXT_PUBLIC_MONO_PUBLIC_KEY` with its matching `MONO_SECRET_KEY`. Only the public key is bundled into the browser. Link a sandbox account from **Settings > Bank account** before trying bank verification. When Mono is still loading the account details, use **Check again** to resume the existing exchange. Configure Resend's verified sender to email real recipients. In local testing, Resend's documented `onboarding@resend.dev` and `delivered@resend.dev` pair can validate the key without sending to a real customer.

The waitlist collects name, email, country, business type (with a description when the type is `OTHER`), and intended use. Submissions are kept in `WaitlistEntry`. A new signup gets one confirmation email through `sendEmail`, and joining still works if that email fails. Joining again with the same email keeps the original submission and place, and sends nothing. The response says when an email had already joined, so add a per-IP rate limit before public deployment. Review entries at `/admin/waitlist`. Plan names, contents and prices for `/pricing` are in `lib/plans.ts`. The business name, address and refund window shown on `/privacy`, `/terms` and `/refunds` are in `lib/company.ts`. The contact email is set at `/admin/settings`. Until Majemu is registered, leave the name, address and CAC number empty. The policies then name Majemu and give the contact email. The 3D pictures are in `public/objects`, and `lib/objects.ts` lists the sizes of the ones that turn. Their frames are AVIF files that load on the first scroll, on larger screens only. The free trial length shown on `/pricing` and in the policies is `trialDays` in `lib/plans.ts`. Nothing starts or ends a trial yet, because billing isn't built.

`/community` lets visitors put up to three coins on the ideas they want built next, and suggest their own. Nobody signs in. The first coin or suggestion sets a random `majemu_visitor` cookie, and only its hash is stored. Coins are in `CommunityCoin`, where the key on visitor and slot stops a fourth coin. Clearing cookies or switching browsers makes someone a new visitor, so treat the piles as opinion and not as votes. Suggestions refuse links, phone numbers and account numbers, and each visitor can send five a day. They are saved in `CommunityIdea` and stay off the page until you reword and publish them at `/admin/ideas`. Taking an idea off the page gives people their coins back. When you build an idea, add it to `built` in `app/(public)/community/page.tsx`. With `AUTH_SECRET` set, one network address is also limited to 90 coins and 30 suggestions an hour, using a keyed hash that is cleared after a day. The address is the last one in `X-Forwarded-For`, so the reverse proxy must put the visitor's own address there. Behind Cloudflare's proxy, restore the visitor's address first (`real_ip` in nginx), or everyone shares one limit.

`/careers` lists the open roles from `lib/careers.ts`. Each opens in a dialog and has its own link, such as `/careers#social-media-manager`. The apply button opens an email to `jobsEmail` in the same file. When a role is filled, take it out of `jobs`.

## Majemu admin

`/admin` is for whoever runs Majemu itself, and has nothing to do with the admin role inside one business's team. Set `ADMIN_EMAILS` to the emails of the Majemu accounts that may open it, with commas between them, and restart the app. An address counts only once its account has confirmed it. When the setting is empty, nobody gets in. Everyone else who is signed in sees the page for addresses that don't exist.

It has one search over everything (Ctrl+K), and shows the waitlist, community ideas, businesses, campaigns, and the emails in `Notification` that failed or are waiting. The pages read through `lib/admin/data.ts`, and changes go through `/api/admin`. Call `requireAdmin` first in every new page and `adminOnly` first in every new route. The admin has its own look: `admin.css`, `lib/admin/fonts.ts` and `components/admin/kit.tsx`, with nothing from `dash.css`. Use `IconButton` for a button that is only an icon, so that it always has a name. `lib/admin/crowd.ts` places the dots on the waitlist page. Past 400 people, each dot stands for several. `searchEverything` in `lib/admin/data.ts` is what the search looks through, so add new lists there. Businesses are only counted: don't show their clients, amounts or documents there. Closing an account there sets `closedAt` on its `User`: the person is signed out and can't sign in, their businesses lock for the whole team, and monthly invoices, reminders, queued emails and bank checks stop. Customers can still open what they were sent, but can't pay or say yes to a quote. It can be opened again for 30 days. After that, the jobs route runs `lib/delete-account.ts`, which deletes the private records, ends the Mono connection and sets `deletedAt`. Sent invoices and their receipts stay. Anything new that reads or works for a business has to ask for `openOwner` from `lib/close-account.ts`, which `workspaceAccess` already does, and any new table with private records has to be added to `lib/delete-account.ts`. A waitlist entry with the same email is separate, so remove it on the waitlist page. Database backups hold deleted records until they expire.

`/admin/settings` holds what can change without touching the server: where customers' replies to invoice emails go, Majemu's contact address, and the name on its emails. It also holds the daily limits for campaign emails and for the invoice emails of one business, and the registered name, CAC number and street address that the policies show. They are in the one row of `Settings`. The page also says which services the server is set up with and when the jobs route last ran (`JobRun`), through `lib/admin/connections.ts`, which must only ever say whether a key is there. Until somebody saves it, `lib/settings.ts` gives the starting values from `lib/company.ts` and `AUTH_EMAIL_FROM`. Keep keys, the sending address and `ADMIN_EMAILS` in the environment: an admin account that gets broken into must not be able to read a key, or let more people in.

Sending a failed email again gives it five new tries. Sign-in codes, password links and waitlist emails go out directly, so a failure there is only in the server's log.

An admin can write to one person from the waitlist, the accounts list or a business page. `sendMessage` in `lib/campaigns.ts` sends it at once through `sendEmail`, so nothing opens the admin's own mail app, and answers come to the contact address.

`/admin/campaigns` writes one email to the waitlist, to people with an account, or to both. Starting it makes a `CampaignEmail` for each person, and the jobs route sends them with `sendCampaigns`: at most `campaignEmailsADay` in any 24 hours, 30 in one run, and none while an invoice email is due. Each row points at the person and never holds their address, which is read again just before sending, so removing someone, closing their account or unsubscribing works halfway through a campaign. Every copy has an unsubscribe link signed with `AUTH_SECRET`, and the headers that give Gmail its own button, so changing that secret breaks the links in emails that have gone out. `/unsubscribe` asks before it does anything, because mail scanners open links. `EmailOptOut` keeps the addresses and only stops campaigns. Pictures are sent inside the email, and ones that no campaign uses are deleted after a day. `lib/email/letter.ts` makes the HTML for the email and for the preview. The waitlist form says that we send news about Majemu, and `newsOk` records it on each `WaitlistEntry`. People who joined before it said so agreed only to hear about the launch, so a campaign with `aboutLaunch` off skips them. Don't set `newsOk` for them.

`/admin/plans` changes the name, price, words and features of each plan. They are in `PlanDetails`, and until somebody saves a plan, `startingPlans` in `lib/plans.ts` gives its words and no price. Read plans with `getPlans` on public pages and `readPlans` elsewhere. Saving updates the pricing page and `llms.txt`, and charges nobody. The page also lists every `Subscription`, whose `plan` holds a key from `planKeys`. Nothing makes a `Subscription` yet: taking payments, starting and ending trials, and limiting features to a plan are still to be built.

In the admin, the breadcrumb is the page's title, so give each page an `<h1 className="unseen">` and don't repeat the name on the screen. Tables use `.people`: values sit on one line in `Cut`, columns marked `mid` hide on a small laptop, and a phone shows the first cell and the ones marked `keep`, with `phone` for lines that only it needs.

## Hidden app

The sign-in pages are in the `app/(desk)` route group: `/desk/enter` signs in, `/desk/begin` creates an account, `/desk/confirm` takes the emailed code, `/desk/recover` asks for a reset link, and `/desk/renew` sets a new password. No public page links to them. The screens are in `components/desk`. Right after sign-up, `lib/pending-account.ts` keeps the password in the browser's memory so that people only type the code. After a reload they type the password again.

In production, `proxy.ts` answers `/desk`, `/admin`, `/api/auth`, `/api/workspaces` and `/api/admin` with the "nothing here" page. Set `DESK_KEY` to a random value of 32 characters or more and open `/desk?key=<DESK_KEY>` once in a browser to let that browser in for 90 days. Changing the key shuts out every browser that used the old one. Set `APP_OPEN=true` to open the app to everyone. In development nothing is hidden. Apple sign-in can't finish while the app is hidden, because Apple's reply doesn't carry the cookie.

This hides the app. It doesn't protect it, so every page and route still checks who is signed in. Have the web server remove the `x-middleware-rewrite` response header, which would show that an address is hidden. In nginx, use `proxy_hide_header x-middleware-rewrite;`. Don't name the hidden addresses in `robots.txt`, `sitemap.xml` or `llms.txt`, and don't add a `[...catch-all]` page at the top level, because Next.js then sends visitors the names of the routes beside it.

## Search engines, AI assistants, and the installable app

`lib/site.ts` holds the site address, the description, and the helpers that give each public page its title, share picture and structured data. `app/robots.ts`, `app/sitemap.ts` and `app/llms.txt/route.ts` produce the files for search engines and AI assistants. Add each new public page to the sitemap and to `llms.txt`. Share pictures are in `public/share`. Set `GOOGLE_SITE_VERIFICATION` and `BING_SITE_VERIFICATION` before building, then submit `/sitemap.xml` in both tools.

`app/manifest.ts` and `public/icons` make the site installable. `components/install.tsx` is the Install Majemu button in the footer, the sidebar, the More sheet and the account page. The installed app starts at `/?from=app`, and `proxy.ts` takes people who are signed in from there to `/desk`. `public/sw.js` stores only `public/offline.html`, so balances and invoices are never shown from an old copy. It runs only in production, over HTTPS or on `localhost`.

## Cookies

`components/cookie-notice.tsx` asks about cookies on the first visit, in a small card at the bottom right, with Accept and Decline. The answer is kept for six months. `lib/cookie-choices.ts` lists the cookies that people can decline. Before adding analytics or anything else that isn't needed for what the visitor asked for, add it to that list, load it only when `allows` says yes, and describe it under Cookies in `app/(public)/privacy/page.tsx`. Everyone is then asked again.

## Beta pilot

Password sign-in requires `AUTH_URL` and `AUTH_SECRET`. The login route issues the same database-backed session cookie as Auth.js, so `/api/auth/session`, sign-out, and workspace permissions work for both password and social sessions. Password reset revokes those sessions. The login route allows ten attempts per email per 15-minute window. Configure an ingress rate limit for auth endpoints before exposing the beta publicly.

For a live pilot, apply all migrations, configure the production HTTPS origin, set `MONO_SECRET_KEY`, and use a verified Resend sender with `RESEND_API_KEY` and `AUTH_EMAIL_FROM`. Configure `INVOICE_JOBS_SECRET` and have the hosting scheduler send an authenticated POST to `/api/internal/invoice-jobs`. Keep provider and scheduler secrets on the server.

Using consenting test accounts, verify one complete flow from signup and email verification through workspace setup, invoice publication, a small transfer to the seller's existing account, recorded confirmation, and receipt delivery. Repeat it for the banks and transfer portals used by your first sellers. Record whether the invoice reference survives and how long the credit takes to appear. The current worker reads available transaction data. If a transfer cannot be matched, test seller confirmation from the bank statement. Also test a fully paid invoice with a due reminder and a recurring schedule with repeated job calls.

## Launch scope

Launch with NGN invoices and plan for three months with no platform fee. Whether that window is shared across the launch or starts when each business signs up remains a product decision. The schema reserves subscription records for paid plans. It does not enforce trial dates or charge fees. Payment processor fees, if applicable, should be disclosed separately.

The first end-to-end acceptance flow is an NGN invoice with a deposit and a final payment on the same link. Confirm that replaying the webhook leaves the balance unchanged, that simultaneous payments are both reflected, and that a notification failure cannot roll back a confirmed payment.

For the product, audience, marketing, and launch planning, see [PRODUCT_SCOPE.md](./PRODUCT_SCOPE.md).

See the [Next.js App Router docs](https://nextjs.org/docs/app) and the [Prisma ORM 7 PostgreSQL guide](https://www.prisma.io/docs/v7/prisma-orm/quickstart/postgresql).


## Expenses and cash flow

Routes are scoped to `/api/workspaces/:workspaceId`. Amounts are strings in minor units, and expense dates are `YYYY-MM-DD`.

| Route | Access | Purpose |
| --- | --- | --- |
| `POST /expenses` | Owner, admin, or staff granted permission | Record `amount`, `incurredOn`, `vendor`, `category`, optional `notes` and `invoiceId`. Currency comes from the workspace. |
| `GET /expenses?invoiceId=&cursor=` | Owner or admin | List active expenses, optionally linked to a particular invoice. Follow `nextCursor` for more results. |
| `GET /expenses/:expenseId`, `PUT /expenses/:expenseId`, `DELETE /expenses/:expenseId` | Owner or admin | Read, replace, or void an expense. Voiding keeps the record and its audit fields. |
| `GET /expenses/:expenseId/history` | Owner or admin | View expense creation, edits, and voiding with actor and timestamp. Use the returned `nextCursor` for older entries. |
| `GET /expenses/:expenseId/receipt` | Owner or admin | Download the private receipt. Expense details include its content type and size when attached. |
| `PUT /expenses/:expenseId/receipt` | Owner or admin | Attach or replace a receipt on an active expense. Send the raw file with its Content-Type. Supports PDF, JPEG, and PNG up to 5 MiB. |
| `DELETE /expenses/:expenseId/receipt` | Owner or admin | Remove the receipt from an active expense. |
| `PUT /members/:userId/expense-permission` | Owner | Set `canRecordExpenses` for an existing staff member. The permission allows creation only. |
| `GET /finances?month=YYYY-MM` | Owner or admin | Confirmed payments, succeeded refunds, recorded expenses, and net cash flow grouped by currency. Outstanding invoices are a current snapshot separate from the month's cash flow. |
| `GET /finances/activity?month=YYYY-MM` | Owner or admin | List confirmed payments, succeeded refunds, and active expenses. Optional filters include `type` (PAYMENT, REFUND, or EXPENSE), `currency`, `limit` (1–100, default 25), and `cursor` (the previous page’s `nextCursor`). Keep filters fixed across pages. |
| `GET /finances/export?month=YYYY-MM` | Owner or admin | Download the month's individual payment, refund, and expense records as CSV. |

Send an optional `Idempotency-Key` header when creating an expense. Generate a new key for each expense and reuse it on retries. The first request returns `201`, a matching repeat returns `200` with the original expense ID, and a repeat with different details returns `409`. Keys are scoped to the workspace and submitting user.

Reports default to the current month in Africa/Lagos. Voided expenses are excluded. Invoices and quotes alone do not add to cash flow.

