# Majemu Product Scope

## Product promise

**Majemu is an invoicing and collections platform for Nigerian individuals and small businesses that need to issue invoices, receive bank transfers, and manage installment payments.**

The core brand message is:

> **Create professional invoices, share one payment link, and track every naira paid.**

Majemu may also be positioned more simply as:

> **Flexible invoicing for Nigerian freelancers and small businesses.**

## Primary users

### Freelancers

- Designers
- Developers
- Consultants
- Creatives
- Writers
- Coaches
- Personal-service providers

### Small organizations

- Agencies
- Contractors
- Service businesses
- Suppliers
- Small professional firms
- Businesses with staff and administrative roles

### Customers

The customer-facing product allows clients to:

- Open an invoice without creating an account.
- View the amount and payment schedule.
- Pay an outstanding installment or the full balance.
- Receive direct bank-transfer instructions.
- Report or verify a transfer.
- View payment history and receipts.

## Problems Majemu solves

- Unclear or inconsistent invoice formatting.
- Difficult tracking of partial payments.
- Customers paying the wrong or an unclear amount.
- Lost payment evidence.
- Manual balance calculations.
- Inefficient follow-up and payment reminders.
- Disorganized recurring billing.
- Confusion over which installment remains outstanding.

## Core feature scope

### Invoice and quote management

Users can create:

- Quotes.
- Invoices.
- Draft documents.
- Documents with multiple line items.
- VAT-inclusive or discounted invoices.
- Documents with due dates and payment terms.
- Documents with workspace or invoice-specific branding.

Majemu calculates:

- Line totals.
- Subtotals.
- Discounts.
- VAT.
- Final balances.
- Individual installment amounts.

### Customer management

Each workspace can maintain:

- Customer names.
- Email addresses.
- Physical addresses.
- WhatsApp information.
- Customer-specific notes.
- Customer opt-in status for future WhatsApp messaging.

### Reusable catalog

Businesses can store:

- Common products.
- Standard services.
- Unit prices.
- Tax rates.

### Public invoice links

Publishing turns a draft into an immutable issued document and creates a public link. The link contains:

- Frozen business details.
- Frozen client details.
- Invoice items.
- Discounts and VAT.
- Payment terms.
- Outstanding balance.
- Installments.
- Payment history.
- Printable invoices and receipts.

Anyone with the link can access it, so users should share it only with intended customers.

### Installment payment

Majemu supports payment schedules split by percentage, for example:

- 20% deposit.
- 50% on delivery.
- 30% on completion.

Majemu can:

- Calculate exact minor-unit amounts.
- Set installment due dates.
- Require manual installment release.
- Let customers pay the next outstanding installment.
- Let customers pay the complete balance.
- Allocate payments across installments.

### Direct bank collection

Majemu provides the seller's receiving account and generates a unique payment reference such as:

- **MJM-…**

The customer:

1. Transfers in a banking application.
2. Uses the Majemu reference in the narration.
3. Reports the transfer.
4. Waits for confirmation or checks automatically.
5. Receives an updated balance and receipt.

No customer funds pass through Majemu. The product is a payment reference and reconciliation layer rather than a collection account.

### Bank verification

With Mono, Majemu can:

- Connect a seller's bank account.
- Inspect linked account data.
- Match a bank credit to an invoice.
- Verify the narration reference.
- Confirm an expected amount.
- Leave uncertain transfers pending for merchant review.

Matching depends on reliable bank narration and bank-feed availability.

### Receipts and refunds

For every confirmed payment, Majemu can:

- Create a payment receipt.
- Snapshot the invoice and payment terms.
- Record the balance after payment.
- Preserve the original receipt after a refund.
- Record successful or failed refunds.

### Reminders

Majemu supports scheduled email reminders for:

- Due invoices.
- Individual installments.
- Recurring retainers.

Before sending a reminder, the system rechecks the outstanding balance.

### Recurring invoices

Businesses can create monthly templates for:

- Retainers.
- Subscriptions.
- Maintenance agreements.
- Ongoing services.
- Regular monthly engagements.

Each run creates a new invoice occurrence and prevents duplicates if the scheduler retries.

### Workspace and account management

Majemu supports:

- Email verification.
- Password sign-in.
- Google and Apple sign-in.
- Owners.
- Admins.
- Staff.
- Workspace-specific billing profiles.
- Role-based permissions.
- Password reset.
- Session invalidation.

## Market positioning

### Primary market message

> **A simple invoice and payment-control platform for Nigerian freelancers and service businesses.**

### Secondary market message

> **Create a document once, collect it in installments, and stop chasing payment manually.**

### Position against alternatives

Majemu should not initially market itself as:

- A replacement for a full accounting system.
- A bank or card processor.
- A free universal payment gateway.
- An inventory or payroll platform.
- A comprehensive enterprise finance suite.

The defensible initial position is:

- Better than invoices sent as PDFs or spreadsheets.
- More structured than WhatsApp payment requests.
- Easier for clients to understand than separate message, invoice, and payment threads.
- More visible than a manual spreadsheet or phone-based balance tracker.
- Designed specifically for Nigerian bank transfers and installments.

## Most marketable workflows

### Deposit and final payment

- Send a 50% deposit invoice.
- Customer pays the deposit.
- Majemu tracks the remaining balance.
- The customer receives a final-payment link.
- Receipt and payment history remain attached to the invoice.

### Service completion milestone

- Split a project into approved milestones.
- Release each manual installment when work is completed.
- Avoid ambiguous payment dates.

### Recurring retainers

- Issue monthly invoices automatically.
- Schedule reminders.
- Keep the recurring client's payment history together.

### Public client experience

- The customer sees one payment link.
- The amount, terms, bank details, and due date are clear.
- The customer reports or verifies the transfer.
- The business gets a complete receipt trail.

## Recommended initial audience

Launch with a narrow target segment:

- **Nigerian freelancers and creative agencies billing from roughly ₦50,000 to ₦5 million per invoice.**
- **Businesses that already receive most payments through direct bank transfer.**
- **Sellers who bill a few repeating clients rather than high-volume retail customers.**
- **People who currently send PDFs, screenshots, or payment requests through WhatsApp.**

This audience is more likely to value:

- One shareable link.
- Installments.
- Payment references.
- Clear balances.
- Receipts.
- Low setup effort.

Avoid broad national advertising initially.

## Proposed launch scope

### Launch as

- Web application.
- NGN invoices.
- Freestanding freelancer or small-business workspaces.
- Direct bank transfer collection.
- Optional Mono bank-feed verification.
- Email notifications.
- Public share links.
- Browser-printable documents and receipts.
- Basic account and workspace management.

### Planned after the pilot

- Card payment processing.
- WhatsApp delivery.
- Custom PDF delivery.
- Subscription billing.
- Paid plans.
- Multi-currency invoicing.
- Withholding tax handling.
- Accounting integrations.
- Inventory management.
- Payroll or expense tools.

## Beta constraints

Marketing should avoid overstating:

- Payments are not held or processed by Majemu.
- Bank verification depends on supported accounts and reliable narration.
- Automated verification is not guaranteed.
- Card checkout is not yet the primary payment method.
- WhatsApp is not fully operational.
- Custom PDF rendering is not implemented.
- Full accounting and tax compliance are outside the pilot scope.

## Potential business model

The repository reserves future subscription records but does not currently enforce billing limits or fees.

Possible plans:

- A free or trial pilot.
- Monthly plans based on workspace size or invoice limits.
- A premium recurring-invoice tier.
- A team tier with staff or admin seats.
- An enterprise tier with custom branding and bank workflows.
- Optional premium bank verification or automation.

Payment processor or transaction fees should be disclosed separately.

## Recommended marketing narrative

### Best headline

> **Get paid without losing track of the balance.**

### Supporting headline

> **Send a single invoice link for deposits, final payments, and receipts.**

### Three-part explanation

1. **Create** — Add the client, line items, and VAT or discounts.
2. **Split** — Divide the invoice into clear installments or retainers.
3. **Track** — Share one link, collect bank transfers, and maintain a payment and receipt trail.

## Marketing channels

### Initial content

- Freelancer invoice mistakes.
- How to request a 50% deposit.
- Direct bank-transfer reference examples.
- Receipt templates and payment tracking.
- Monthly retainer invoicing.
- How to handle late or partial payments.

### Distribution

- WhatsApp communities.
- Freelance and agency groups.
- Nigerian creator communities.
- Business owner and founder communities.
- LinkedIn founder and business content.
- Referral incentives for the first workspace owners.
- Direct demos with agencies and consultants.

### Early-access offer

- Three months free for pilot businesses.
- Free onboarding.
- One-to-one setup for bank transfers.
- Help with the first invoice.
- A short feedback interview.

## Features to lead with

Do not lead with the database or integrations. Lead with outcomes:

- **One link instead of WhatsApp confusion.**
- **Clear deposit and balance.**
- **Professional invoices and receipts.**
- **Bank-transfer payment references.**
- **Automatic payment tracking.**
- **Recurring monthly billing.**
- **Frozen records that protect what was agreed.**

Majemu should market itself as **a collection workflow, not only an invoice generator**.
