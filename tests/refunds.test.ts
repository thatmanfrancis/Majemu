import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";

// These tests write records, so they only run against a database named explicitly for testing.
const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl) throw new Error("Set TEST_DATABASE_URL to a disposable, migrated PostgreSQL database.");
process.env.DATABASE_URL = databaseUrl;

const { prisma } = await import("@/lib/prisma");
const { getDocument } = await import("@/lib/dash/data");
const { currentFinancialMonth, getFinancialOverview } = await import("@/lib/financial-overview");
const { saveInvoiceDraft } = await import("@/lib/invoices");
const { cancelInvoice, getSharedInvoice, publishInvoice } = await import("@/lib/invoice-sharing");
const { getPublicReceipt } = await import("@/lib/payment-receipts");
const { recordManualPayment } = await import("@/lib/payments");
const { recordManualRefund } = await import("@/lib/refunds");
const { invoiceDraftSchema } = await import("@/validations/invoices");

after(() => prisma.$disconnect());

async function paid(amount: string) {
  const user = await prisma.user.create({ data: { email: `${randomUUID()}@example.com`, emailVerified: new Date() } });
  const business = await prisma.business.create({ data: { ownerId: user.id, name: "Ada Studio" } });
  const client = await prisma.client.create({ data: { businessId: business.id, name: "Bello Foods" } });
  const saved = await saveInvoiceDraft(business.id, user.id, invoiceDraftSchema.parse({
    clientId: client.id, issueDate: "2026-12-01", items: [{ description: "Website", qty: "1", unitPrice: "10000" }],
  }));
  assert.ok("invoice" in saved && saved.invoice);
  const { id } = saved.invoice;
  await publishInvoice(business.id, id, user.id);
  assert.equal((await recordManualPayment(business.id, id, user.id, { requestId: randomUUID(), amount, method: "CASH" })).status, 201);
  const payment = await prisma.payment.findFirstOrThrow({ where: { invoiceId: id } });
  const refund = (back: string, more: object = {}, userId = user.id) => recordManualRefund(business.id, id, userId, { requestId: randomUUID(), paymentId: payment.id, amount: back, ...more });
  return { id, businessId: business.id, userId: user.id, payment, refund };
}

test("a refund counts as money out and leaves the balance and the receipt alone", async () => {
  const { id, businessId, userId, refund } = await paid("6000");
  assert.equal((await refund("2000", { reason: "Smaller job" })).status, 201);
  const document = await getDocument(businessId, id);
  assert.deepEqual([document?.details.balance, document?.details.status, document?.payments[0].refunded, document?.payments[0].refunds[0].reason], ["4000", "PART_PAID", "2000", "Smaller job"]);
  assert.equal(document?.events.find(({ type }) => type === "REFUNDED")?.amount, "2000");

  const { publicToken: token } = await prisma.invoice.findUniqueOrThrow({ where: { id } });
  assert.equal((await getSharedInvoice(token))?.payments[0].refunded, "2000");
  const receipt = await prisma.paymentReceipt.findFirstOrThrow({ where: { payment: { invoiceId: id } } });
  const shown = await getPublicReceipt(token, receipt.id);
  assert.deepEqual([shown?.payment.amount, shown?.balanceAfter, shown?.payment.refunds[0].amount], ["6000", "4000", "2000"]);
  // The reason is for the business only.
  assert.ok(!JSON.stringify([shown, await getSharedInvoice(token)]).includes("Smaller job"));

  const [total] = (await getFinancialOverview(businessId, userId, currentFinancialMonth()))!.totals;
  assert.deepEqual([total.moneyIn, total.refunds, total.netCashFlow], ["6000", "2000", "4000"]);
});

test("no more can go back than came in, however it is sent", async () => {
  const { refund, id, payment } = await paid("6000");
  const statuses = (await Promise.all([refund("4000"), refund("4000"), refund("4000")])).map(({ status }) => status).sort();
  assert.deepEqual(statuses, [201, 409, 409]);
  const requestId = randomUUID();
  const twice = await Promise.all([refund("1000", { requestId }), refund("1000", { requestId })]);
  assert.deepEqual(twice.map(({ status }) => status).sort(), [200, 201]);
  assert.equal((await refund("500", { requestId })).status, 409);
  assert.equal((await refund("1000", { refundedAt: "2020-01-01T12:00:00+01:00" })).status, 422);
  assert.equal((await refund("1000", { refundedAt: "2099-01-01T12:00:00+01:00" })).status, 422);
  assert.equal(await prisma.paymentRefund.count({ where: { paymentId: payment.id } }), 2);
  assert.equal(await prisma.invoiceEvent.count({ where: { invoiceId: id, type: "REFUNDED" } }), 2);
});

test("only owners and admins record refunds, and only for their own payments", async () => {
  const one = await paid("6000");
  const other = await paid("6000");
  assert.equal((await one.refund("100", {}, other.userId)).status, 404);
  assert.equal((await one.refund("100", { paymentId: other.payment.id })).status, 404);
  const staff = await prisma.user.create({ data: { email: `${randomUUID()}@example.com`, emailVerified: new Date() } });
  await prisma.businessMember.create({ data: { businessId: one.businessId, userId: staff.id, role: "STAFF" } });
  assert.equal((await one.refund("100", {}, staff.id)).status, 404);
});

test("an invoice can be cancelled once all of its money went back", async () => {
  const { id, businessId, userId, refund } = await paid("6000");
  await refund("5999");
  assert.equal((await cancelInvoice(businessId, id, userId)).status, 409);
  await refund("1");
  assert.equal((await cancelInvoice(businessId, id, userId)).status, 200);
  const [total] = (await getFinancialOverview(businessId, userId, currentFinancialMonth()))!.totals;
  assert.deepEqual([total.moneyIn, total.refunds, total.netCashFlow], ["6000", "6000", "0"]);
});
