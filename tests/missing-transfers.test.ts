import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, beforeEach, test } from "node:test";

// These tests write records, so they only run against a database named explicitly for testing.
const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl) throw new Error("Set TEST_DATABASE_URL to a disposable, migrated PostgreSQL database.");
Object.assign(process.env, {
  DATABASE_URL: databaseUrl, MONO_SECRET_KEY: "test", AUTH_URL: "https://majemu.example", RESEND_API_KEY: "test",
  AUTH_EMAIL_FROM: "Majemu <hello@mail.majemu.example>", EMAIL_PROVIDER: "resend",
});

const { prisma } = await import("@/lib/prisma");
const { saveInvoiceDraft } = await import("@/lib/invoices");
const { cancelInvoice, getSharedInvoice, publishInvoice } = await import("@/lib/invoice-sharing");
const { beginBankTransfer, markTransferMissing, recordManualPayment, reportBankTransfer } = await import("@/lib/payments");
const { checkReportedBankTransfer } = await import("@/lib/bank-verification");
const { sendQueuedInvoiceEmails } = await import("@/lib/invoice-notifications");
const { sendPasswordResetEmail } = await import("@/lib/auth/password-reset");
const { invoiceDraftSchema } = await import("@/validations/invoices");

after(() => prisma.$disconnect());

const total = "15000000";
const bank = { bankCode: "058", bankName: "Test Bank", accountNumber: "0123456789", accountName: "Ada" };
type Email = { to: string[]; subject: string; text: string; reply_to?: string };
let sent: Email[] = [];
let credits: object[] = [];
let answer = () => Response.json({ id: "1" });

// Stand-in for Resend and Mono. No request leaves the machine.
globalThis.fetch = async (input, options) => {
  const url = String(input);
  if (url === "https://api.resend.com/emails") {
    sent.push(JSON.parse(String(options?.body)));
    return answer();
  }
  assert.ok(url.startsWith("https://api.withmono.com/"), `Unexpected request to ${url}`);
  return Response.json({ status: "successful", data: url.includes("/transactions") ? credits : { account: {
    name: "Ada", account_number: bank.accountNumber, currency: "NGN", institution: { name: bank.bankName, bank_code: bank.bankCode },
  } } });
};
beforeEach(async () => {
  sent = [];
  credits = [];
  answer = () => Response.json({ id: "1" });
  await prisma.notification.updateMany({ where: { status: "PENDING" }, data: { status: "CANCELED" } });
});

async function setup() {
  const user = await prisma.user.create({ data: { email: `${randomUUID()}@example.com`, emailVerified: new Date() } });
  const business = await prisma.business.create({ data: { ownerId: user.id, name: "Ada Studio", bankTransferDetails: bank, monoAccountId: randomUUID() } });
  const client = await prisma.client.create({ data: { businessId: business.id, name: "Bello Foods" } });
  const saved = await saveInvoiceDraft(business.id, user.id, invoiceDraftSchema.parse({
    clientId: client.id, issueDate: "2026-12-23", items: [{ description: "Website", qty: "1", unitPrice: total }],
  }));
  assert.ok("invoice" in saved && saved.invoice);
  const { id } = saved.invoice;
  await publishInvoice(business.id, id, user.id);
  const { publicToken: token } = await prisma.invoice.findUniqueOrThrow({ where: { id } });
  const { reference } = await beginBankTransfer(token, "FULL_BALANCE");
  assert.ok(reference);
  return {
    id, token, reference, businessId: business.id, userId: user.id, email: user.email!,
    report: () => reportBankTransfer(token, reference),
    missing: (userId = user.id, businessId = business.id) => markTransferMissing(businessId, id, userId, reference),
    async bankFinds() {
      credits = [{ id: `txn-${reference}`, type: "credit", amount: Number(total), narration: `NIP/${reference}`, date: new Date().toISOString() }];
      return checkReportedBankTransfer(token, reference);
    },
    record: (fields: object) => recordManualPayment(business.id, id, user.id, { requestId: randomUUID(), amount: total, method: "TRANSFER", ...fields }),
  };
}

test("the owner gets one email when a client says they sent money", async () => {
  const { id, email, report, reference } = await setup();
  await Promise.all([report(), report()]);
  await sendQueuedInvoiceEmails(new Date());
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].to, [email]);
  assert.equal(sent[0].reply_to, "hello@getmajemu.com");
  assert.equal(sent[0].subject, "Bello Foods says they sent ₦150,000");
  assert.ok(sent[0].text.includes(reference) && sent[0].text.endsWith(`https://majemu.example/desk/invoices/${id}`));
});

test("a payment found by the bank check sends one email, in place of the question", async () => {
  const { report, bankFinds } = await setup();
  await report();
  assert.equal(await bankFinds(), "confirmed");
  await sendQueuedInvoiceEmails(new Date());
  assert.deepEqual(sent.map(({ subject }) => subject), ["Bello Foods paid ₦150,000"]);
});

test("a transfer that may be recorded already asks the owner by email", async () => {
  const { report, bankFinds, record } = await setup();
  await report();
  assert.equal((await record({ separatePayment: true, amount: total, method: "TRANSFER" })).status, 201);
  await prisma.payment.updateMany({ data: { declaredSeparate: false } });
  assert.equal(await bankFinds(), "held");
  await sendQueuedInvoiceEmails(new Date());
  assert.deepEqual(sent.map(({ subject }) => subject), ["Is this the same ₦150,000?"]);
});

test("money that never came frees the invoice, and the client can say it again", async () => {
  const { token, id, businessId, userId, report, missing, reference } = await setup();
  await report();
  assert.equal((await cancelInvoice(businessId, id, userId)).status, 409);
  assert.deepEqual((await Promise.all([missing(), missing()])).map(({ status }) => status).sort(), [200, 409]);
  let shared = await getSharedInvoice(token);
  assert.deepEqual([shared?.reported, shared?.missing, shared?.amountPaid], [[], total, "0"]);
  // The email that asked about it hadn't gone, so it stays back.
  await sendQueuedInvoiceEmails(new Date());
  assert.equal(sent.length, 0);

  const again = await beginBankTransfer(token, "FULL_BALANCE");
  assert.deepEqual([again.reference, again.state], [reference, "AWAITING_TRANSFER"]);
  await report();
  shared = await getSharedInvoice(token);
  assert.deepEqual([shared?.reported, shared?.missing], [[total], null]);
  await sendQueuedInvoiceEmails(new Date());
  assert.equal(sent.length, 1);

  await missing();
  assert.equal((await cancelInvoice(businessId, id, userId)).status, 200);
});

test("money that turns up late can still be recorded", async () => {
  const { token, report, missing, record, reference } = await setup();
  await report();
  await missing();
  assert.equal((await record({ transferReference: reference })).status, 201);
  const shared = await getSharedInvoice(token);
  assert.deepEqual([shared?.amountPaid, shared?.missing], [total, null]);
  assert.equal((await missing()).status, 409);
});

test("only an owner or admin of that business can say it never came", async () => {
  const one = await setup();
  const other = await setup();
  await one.report();
  const staff = await prisma.user.create({ data: { email: `${randomUUID()}@example.com`, emailVerified: new Date() } });
  await prisma.businessMember.create({ data: { businessId: one.businessId, userId: staff.id, role: "STAFF" } });
  assert.equal((await one.missing(staff.id)).status, 404);
  assert.equal((await one.missing(other.userId)).status, 404);
  assert.equal((await one.missing(other.userId, other.businessId)).status, 409);
  assert.deepEqual((await getSharedInvoice(one.token))?.reported, [total]);
});

const waiting = (businessId: string, size: number) => prisma.notification.createMany({ data: Array.from({ length: size }, (_, index) => ({
  businessId, channel: "EMAIL" as const, recipient: "client@example.com", event: "invoice_opened", payload: { number: `INV-${index}` }, nextAttemptAt: new Date(0),
})) });

test("one run sends more than a handful of emails", async () => {
  const { businessId } = await setup();
  await waiting(businessId, 12);
  assert.equal((await sendQueuedInvoiceEmails(new Date())).sent, 12);
});

test("at Resend's limit, everything waits and no email loses a try", async () => {
  const { businessId } = await setup();
  await waiting(businessId, 3);
  answer = () => new Response(null, { status: 429 });
  assert.deepEqual(await sendQueuedInvoiceEmails(new Date()), { sent: 0, failed: 0, canceled: 0 });
  assert.equal(sent.length, 1);
  const rows = await prisma.notification.findMany({ where: { businessId, event: "invoice_opened" } });
  assert.ok(rows.every(({ status, attemptCount }) => status === "PENDING" && attemptCount === 0));
});

test("someone who joined with Google is told so, once a minute at most", async () => {
  const email = `${randomUUID()}@example.com`;
  await prisma.user.create({ data: { email, emailVerified: new Date(), accounts: { create: { type: "oidc", provider: "google", providerAccountId: randomUUID() } } } });
  await sendPasswordResetEmail(email);
  await sendPasswordResetEmail(email);
  assert.equal(sent.length, 1);
  assert.ok(sent[0].text.includes("You sign in to Majemu with Google") && !sent[0].text.includes("token"));
  await sendPasswordResetEmail("nobody@example.com");
  assert.equal(sent.length, 1);

  const withPassword = `${randomUUID()}@example.com`;
  await prisma.user.create({ data: { email: withPassword, emailVerified: new Date(), passwordHash: "x" } });
  await sendPasswordResetEmail(withPassword);
  assert.ok(sent[1].text.includes("/desk/renew#token="));
});
