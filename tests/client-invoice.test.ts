import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";

// These tests write records, so they only run against a database named explicitly for testing.
const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl) throw new Error("Set TEST_DATABASE_URL to a disposable, migrated PostgreSQL database.");
process.env.DATABASE_URL = databaseUrl;

const { prisma } = await import("@/lib/prisma");
const { brandColours } = await import("@/lib/brand");
const { countNeeds, getDocument, listDocuments, listQuotes } = await import("@/lib/dash/data");
const { saveInvoiceDraft } = await import("@/lib/invoices");
const { acceptQuote, cancelInvoice, getSharedInvoice, publishInvoice } = await import("@/lib/invoice-sharing");
const { emailInvoice, sendQueuedInvoiceEmails } = await import("@/lib/invoice-notifications");
const { beginBankTransfer, reportBankTransfer } = await import("@/lib/payments");
const { invoiceDraftSchema } = await import("@/validations/invoices");

after(() => prisma.$disconnect());

const bank = { bankCode: "058", bankName: "Test Bank", accountNumber: "0123456789", accountName: "Ada" };

async function share(fields: object, bankTransferDetails?: typeof bank) {
  const user = await prisma.user.create({ data: { email: `${randomUUID()}@example.com`, emailVerified: new Date() } });
  const business = await prisma.business.create({ data: { ownerId: user.id, name: "Ada Studio", bankTransferDetails } });
  const client = await prisma.client.create({ data: { businessId: business.id, name: "Bello Foods", email: "bello@example.com" } });
  const saved = await saveInvoiceDraft(business.id, user.id, invoiceDraftSchema.parse({
    clientId: client.id, issueDate: "2026-12-01", items: [{ description: "Website", qty: "1", unitPrice: "15000000" }], ...fields,
  }));
  assert.ok("invoice" in saved && saved.invoice);
  const { id } = saved.invoice;
  await publishInvoice(business.id, id, user.id);
  const { publicToken: token } = await prisma.invoice.findUniqueOrThrow({ where: { id } });
  return { id, token, businessId: business.id, userId: user.id };
}

test("a client says yes to a quote once, and the owner gets one email", async () => {
  const { id, token, businessId } = await share({ type: "QUOTE", dueDate: "2099-01-01" });
  assert.equal((await getSharedInvoice(token))?.acceptedAt, null);
  const statuses = (await Promise.all([acceptQuote(token), acceptQuote(token), acceptQuote(token)])).map(({ status }) => status).sort();
  assert.deepEqual(statuses, [200, 200, 201]);
  assert.equal(await prisma.invoiceEvent.count({ where: { invoiceId: id, type: "QUOTE_ACCEPTED" } }), 1);
  assert.equal(await prisma.notification.count({ where: { invoiceId: id, event: "quote_accepted" } }), 1);
  assert.ok((await getSharedInvoice(token))?.acceptedAt);
  assert.ok((await getDocument(businessId, id))?.acceptedAt);
  assert.equal((await listDocuments(businessId, "QUOTE"))[0].accepted, true);
});

test("a quote moves from waiting to agreed to invoiced, and back when that invoice is discarded", async () => {
  const { id, token, businessId, userId } = await share({ type: "QUOTE", dueDate: "2099-01-01" });
  const state = async () => [(await listQuotes(businessId))[0].status, (await getDocument(businessId, id))?.state, await countNeeds(businessId)];
  assert.deepEqual(await state(), ["SENT", "SENT", 0]);
  await acceptQuote(token);
  assert.deepEqual(await state(), ["ACCEPTED", "ACCEPTED", 1]);

  const { clientId } = await prisma.invoice.findUniqueOrThrow({ where: { id } });
  const draft = (quoteId?: string) => invoiceDraftSchema.parse({ clientId, quoteId, issueDate: "2026-12-01", items: [{ description: "Website", qty: "1", unitPrice: "15000000" }] });
  await saveInvoiceDraft(businessId, userId, draft());
  assert.equal((await state())[0], "ACCEPTED");
  const made = await saveInvoiceDraft(businessId, userId, draft(id));
  assert.ok("invoice" in made && made.invoice);
  // Both drafts wait to be finished. The quote doesn't.
  assert.deepEqual(await state(), ["INVOICED", "INVOICED", 2]);
  assert.equal((await getDocument(businessId, id))?.made?.id, made.invoice.id);

  await cancelInvoice(businessId, made.invoice.id, userId);
  assert.equal((await state())[0], "ACCEPTED");
  await prisma.invoice.update({ where: { id }, data: { dueDate: new Date("2020-01-01") } });
  assert.equal((await state())[0], "ACCEPTED");
  await prisma.invoiceEvent.deleteMany({ where: { invoiceId: id, type: "QUOTE_ACCEPTED" } });
  assert.equal((await state())[0], "ENDED");

  // A quote from another business isn't linked.
  const other = await share({ type: "QUOTE" });
  await saveInvoiceDraft(businessId, userId, draft(other.id));
  assert.equal((await listQuotes(other.businessId))[0].status, "SENT");
});

test("a client can't say yes to an invoice, a cancelled quote or a price that has ended", async () => {
  const invoice = await share({});
  assert.equal((await acceptQuote(invoice.token)).status, 404);
  const old = await share({ type: "QUOTE", dueDate: "2026-12-02" });
  await prisma.invoice.update({ where: { id: old.id }, data: { dueDate: new Date("2020-01-01") } });
  assert.equal((await acceptQuote(old.token)).status, 409);
  const cancelled = await share({ type: "QUOTE" });
  await cancelInvoice(cancelled.businessId, cancelled.id, cancelled.userId);
  assert.equal((await acceptQuote(cancelled.token)).status, 404);
  assert.equal(await prisma.invoiceEvent.count({ where: { invoiceId: { in: [invoice.id, old.id, cancelled.id] }, type: "QUOTE_ACCEPTED" } }), 0);
});

test("the shared invoice says whether it can be paid by transfer and what the client reported", async () => {
  assert.equal((await getSharedInvoice((await share({})).token))?.canTransfer, false);
  const { token } = await share({ receiptChannels: ["EMAIL"] }, bank);
  const before = await getSharedInvoice(token);
  assert.deepEqual([before?.canTransfer, before?.emailsReceipts, before?.reported], [true, true, []]);
  const { reference } = await beginBankTransfer(token, "FULL_BALANCE");
  await reportBankTransfer(token, reference!);
  const shared = await getSharedInvoice(token);
  assert.deepEqual(shared?.reported, ["15000000"]);
  // Contact and bank details stay out of what the link gives away.
  assert.ok(!JSON.stringify(shared).includes("bello@example.com") && !JSON.stringify(shared).includes(bank.accountNumber));
});

test("words stay readable on any brand colour", () => {
  const ink = (colour: string) => (brandColours(colour) as Record<string, string>)["--ink"];
  assert.deepEqual(["#050505", "#ffe14d", "#ffffff", "#0b5d3b", "red; x"].map(ink), ["#ffffff", "#050505", "#050505", "#ffffff", "#ffffff"]);
});

test("an owner emails the link once, to the client's own address or one they add", async () => {
  const { id, token, businessId, userId } = await share({ message: "Thank you." }, bank);
  const both = await Promise.all([emailInvoice(businessId, id, userId, "someone@example.com"), emailInvoice(businessId, id, userId)]);
  assert.deepEqual(both.map(({ status }) => status).sort(), [202, 409]);
  const [mail] = await prisma.notification.findMany({ where: { invoiceId: id, event: "invoice_sent" } });
  assert.equal(mail.recipient, "bello@example.com");
  assert.ok(JSON.stringify(mail.payload).includes(token) && JSON.stringify(mail.payload).includes("₦150,000 to pay"));
  assert.equal((await getDocument(businessId, id))?.mails[0].status, "PENDING");

  const stranger = await prisma.user.create({ data: { email: `${randomUUID()}@example.com`, emailVerified: new Date() } });
  assert.equal((await emailInvoice(businessId, id, stranger.id)).status, 404);

  // Cancelling stops an email that hasn't gone.
  await cancelInvoice(businessId, id, userId);
  assert.equal((await prisma.notification.findUniqueOrThrow({ where: { id: mail.id } })).status, "CANCELED");
  assert.equal((await emailInvoice(businessId, id, userId)).status, 409);

  const other = await share({});
  const { clientId } = await prisma.invoice.findUniqueOrThrow({ where: { id: other.id } });
  await prisma.client.update({ where: { id: clientId }, data: { email: null } });
  assert.equal((await emailInvoice(other.businessId, other.id, other.userId)).status, 422);
  assert.equal((await emailInvoice(other.businessId, other.id, other.userId, "new@example.com")).status, 202);
  assert.equal((await prisma.client.findUniqueOrThrow({ where: { id: clientId } })).email, "new@example.com");
});

test("the email says what to do and opens the page", async () => {
  const sent: { to: string[]; subject: string; text: string }[] = [];
  const real = globalThis.fetch;
  Object.assign(process.env, { AUTH_URL: "https://majemu.example", RESEND_API_KEY: "test", AUTH_EMAIL_FROM: "Majemu <hello@majemu.example>" });
  // Stand-in for Resend. No email leaves the machine.
  globalThis.fetch = async (input, options) => {
    assert.equal(String(input), "https://api.resend.com/emails");
    sent.push(JSON.parse(String(options?.body)));
    return Response.json({ id: "1" });
  };
  try {
    const { id, token, businessId, userId } = await share({ type: "QUOTE" });
    await emailInvoice(businessId, id, userId);
    // Other tests can leave emails waiting, and a run sends the oldest first.
    await prisma.notification.updateMany({ where: { invoiceId: id }, data: { nextAttemptAt: new Date(0) } });
    await sendQueuedInvoiceEmails(new Date());
    const mine = sent.filter(({ text }) => text.endsWith(`https://majemu.example/invoice/${token}`));
    assert.deepEqual(mine.map(({ to, subject }) => [to, subject]), [[["bello@example.com"], "Your price from Ada Studio"]]);
    assert.equal((await getDocument(businessId, id))?.mails[0].status, "SENT");
  } finally {
    globalThis.fetch = real;
  }
});
