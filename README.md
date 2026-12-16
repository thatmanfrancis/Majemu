# Invoice

Invoice is a Nigeria-first invoicing project for businesses that collect deposits and balance payments. This foundation uses TypeScript, Prisma ORM 7, and PostgreSQL, with Next.js dependencies for future application work. The default Next.js home page is available as a placeholder.

## Local setup

Use Node.js 24 LTS, npm, and a PostgreSQL database. Create an empty database called `invoice` in your local PostgreSQL instance or provision a development database with a hosted provider.

```powershell
Copy-Item .env.example .env
npm install
npm run db:validate
npm run db:migrate
```

Set `DATABASE_URL` in `.env` to your development connection string before running the migration. The example credentials are placeholders. URL-encode special characters in credentials and use the connection settings required by your database provider. Keep `.env` out of Git. Use a development database with permission to create Prisma's shadow database, or configure a separate shadow database through the Prisma configuration.

Run `npm run db:studio` to inspect data and `npm run typecheck` to check TypeScript. Prisma Client is generated during installation. Run `npx prisma generate` after changing the schema. Generated files are ignored by Git. Run `npm run dev` to open the default app locally, or `npm run build` to build it for production.

The initial PostgreSQL migration is in `prisma/migrations`. After changing the schema, create a new development migration with `npm run db:migrate -- --name describe_change`. In deployed environments, apply committed migrations with `npm run db:deploy`. Start the compiled app with `npm start`. Use the server-side `getDb()` accessor in `lib/db.ts` for database access.

## Data model

| Area | Models | Responsibility |
| --- | --- | --- |
| Accounts | User, Business, BusinessMember | Ownership and future staff roles |
| Catalog | Client, Item | Business-scoped customers and reusable products or services |
| Sales | Invoice, InvoiceItem, InvoiceEvent | Quotes, invoices, line items, public links, snapshots, and history |
| Collections | PaymentAccount, Payment, WebhookLog | Payment attempts, confirmed amounts, and durable webhook records |
| Delivery | Reminder, Notification | Scheduled reminders and retryable notifications |
| Platform billing | Subscription | The business's own subscription to Invoice |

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
| Monthly retainers | `RecurringInvoice`, `Invoice.recurringDate` | Clone the draft template into a fresh invoice on each run. A unique series/date pair prevents duplicate invoices when a job retries. Use the anchor day, clamped to the last day of shorter months. Pausing preserves the series and ending prevents future runs. Receipts follow confirmed payments on each occurrence. |
| PDF export | Invoice and receipt snapshots | Render documents on demand from the stored details and issued snapshots. |

The schema and migrations provide persistence. The invoice renderer, scheduler, payment integration, and delivery workers are application-layer work. Keep issued installment schedules and receipt snapshots stable. Apply payments, allocations, refunds, balance changes and outbox records in transactions that serialize updates to the same invoice.

## Verified onboarding and issued invoices

Keep only a SHA-256 hash of each random email verification token. The verification API must match the token email to the user's current email, atomically consume an unexpired token, and set `User.emailVerifiedAt`. When an email changes, clear the verification timestamp and require verification again. Set `Business.workspaceType` and `Business.onboardingCompletedAt` after the verified owner completes the billing profile. These fields do not impose plan or invoice limits.

When publishing an invoice, save its issued business and client details, line items, amounts, currency, dates, terms, and installment schedule in `Invoice.issuedSnapshot`. Published invoice readers and payment flows should use those issued details. The edit API must restrict post-issue changes to `Invoice.message`. In one transaction, lock the invoice, save the previous text (including null when there was no message) and editor in `InvoiceMessageEdit`, then update the current message. Allocate the next revision number while holding the lock and skip unchanged messages. Show message history in revision order under **Edited**, omitting internal editor identifiers from client responses. Existing invoices without an issued snapshot need a legacy read strategy or a backfill from trustworthy records before applying the lock policy.

## Auth.js sign-in

The Prisma schema exposes the standard Auth.js `User`, `Account`, `Session`, and `VerificationToken` models for the Prisma adapter. `User.emailVerified` maps to the existing database column. `EmailVerificationToken` remains separate for the application signup flow. The latest migration carries existing Google and Apple identities forward into `Account`.

Google and Apple provider configuration and the Next.js auth route are still pending. Keep email-based automatic account linking disabled and require sign-in to an existing account before linking a new provider. Require a verified email before allowing workspace onboarding, including for provider profiles without a usable email. Treat Auth.js account tokens as sensitive server-side data.

## Payment processing contract

Create a payment attempt for the exact amount requested. Persist its provider reference, expected amount, currency, and any temporary bank details. This works with multiple attempts per invoice and supports both online and manually recorded payments.

Verify webhook signatures using the raw request body where the provider requires it. Deduplicate and persist the validated event before acknowledging it. In the worker, verify the provider transaction and match its reference, currency and amount to the expected payment. For provider payments, always set both provider and provider reference so the compound unique constraint applies. Use one database transaction to insert the confirmed payment, update the balance with concurrency protection, append the invoice event, and enqueue any payment notification. Use the provider payment timestamp when available. Keep raw payment data access-restricted and define a retention policy before going live.

## Launch scope

Launch with NGN invoices and plan for three months with no platform fee. Whether that window is shared across the launch or starts when each business signs up remains a product decision. The schema reserves subscription records for paid plans. It does not enforce trial dates or charge fees. Payment processor fees, if applicable, should be disclosed separately.

The first end-to-end acceptance flow is an NGN invoice with a deposit and a final payment on the same link. Confirm that replaying the webhook leaves the balance unchanged, that simultaneous payments are both reflected, and that a notification failure cannot roll back a confirmed payment.

See the [Next.js App Router docs](https://nextjs.org/docs/app) and the [Prisma ORM 7 PostgreSQL guide](https://www.prisma.io/docs/v7/prisma-orm/quickstart/postgresql).


