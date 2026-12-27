import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";

// These tests write records, so they only run against a database named explicitly for testing.
const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl) throw new Error("Set TEST_DATABASE_URL to a disposable, migrated PostgreSQL database.");
process.env.DATABASE_URL = databaseUrl;
process.env.MONO_SECRET_KEY = "test";

const { prisma } = await import("@/lib/prisma");
const { saveInvoiceDraft } = await import("@/lib/invoices");
const { publishInvoice, getSharedInvoice } = await import("@/lib/invoice-sharing");
const { answerTransferReview, beginBankTransfer, recordManualPayment, reportBankTransfer } = await import("@/lib/payments");
const { checkReportedBankTransfer } = await import("@/lib/bank-verification");
const { invoiceDraftSchema } = await import("@/validations/invoices");

after(() => prisma.$disconnect());

const half = "7500000";
const bank = { bankCode: "058", bankName: "Test Bank", accountNumber: "0123456789", accountName: "Ada" };

// Stand-in for Mono. No request leaves the machine.
let credits: object[] = [];
globalThis.fetch = async (input) => {
  const url = String(input);
  assert.ok(url.startsWith("https://api.withmono.com/"), `Unexpected request to ${url}`);
  const data = url.includes("/transactions") ? credits : { account: {
    name: "Ada", account_number: bank.accountNumber, currency: "NGN", institution: { name: bank.bankName, bank_code: bank.bankCode },
  } };
  return Response.json({ status: "successful", data });
};

async function setup(percentages = [5000, 5000]) {
  const user = await prisma.user.create({ data: { email: `${randomUUID()}@example.com`, emailVerified: new Date() } });
  const business = await prisma.business.create({ data: {
    ownerId: user.id, name: "Ada Studio", bankTransferDetails: bank, monoAccountId: randomUUID(),
  } });
  const client = await prisma.client.create({ data: { businessId: business.id, name: "Client", email: "client@example.com" } });
  const draft = invoiceDraftSchema.parse({
    clientId: client.id, issueDate: "2026-12-23", items: [{ description: "Website", qty: "1", unitPrice: "15000000" }],
    installments: percentages.map((basisPoints, index) => ({ title: `Part ${index + 1}`, basisPoints })),
  });
  const saved = await saveInvoiceDraft(business.id, user.id, draft);
  assert.ok("invoice" in saved && saved.invoice);
  const invoiceId = saved.invoice.id;
  await publishInvoice(business.id, invoiceId, user.id);
  const { publicToken: token } = await prisma.invoice.findUniqueOrThrow({ where: { id: invoiceId } });

  return {
    token,
    async start(scope: "NEXT_INSTALLMENT" | "FULL_BALANCE" = "NEXT_INSTALLMENT") {
      const { reference } = await beginBankTransfer(token, scope);
      assert.ok(reference);
      return reference;
    },
    report: (reference: string) => reportBankTransfer(token, reference),
    async bankFinds(reference: string, amount = half) {
      credits = [{ id: `txn-${reference}`, type: "credit", amount: Number(amount), narration: `NIP/${reference}`, date: new Date().toISOString() }];
      await checkReportedBankTransfer(token, reference);
    },
    record: (fields: object = {}, userId = user.id) => recordManualPayment(business.id, invoiceId, userId, {
      requestId: randomUUID(), amount: half, method: "TRANSFER", ...fields,
    }),
    answer: (transferReference: string, samePayment: boolean, userId = user.id) =>
      answerTransferReview(business.id, invoiceId, userId, { transferReference, samePayment }),
    async addStaff() {
      const staff = await prisma.user.create({ data: { email: `${randomUUID()}@example.com`, emailVerified: new Date() } });
      await prisma.businessMember.create({ data: { businessId: business.id, userId: staff.id, role: "STAFF" } });
      return staff.id;
    },
    async expectPaid(amount: string, payments: number) {
      const invoice = await getSharedInvoice(token);
      assert.deepEqual({ paid: invoice?.amountPaid, payments: invoice?.payments.length }, { paid: amount, payments });
    },
    state: async (reference: string) => (await prisma.paymentAccount.findFirstOrThrow({ where: { providerRef: reference } })).checkoutState,
  };
}

test("asks before recording a transfer the client already started", async () => {
  const invoice = await setup();
  const reference = await invoice.start();
  await invoice.report(reference);

  const asked = await invoice.record();
  assert.equal(asked.status, 409);
  assert.equal(asked.code, "POSSIBLE_DUPLICATE");
  assert.equal(asked.match?.reference, reference);
  await invoice.expectPaid("0", 0);

  assert.equal((await invoice.record({ transferReference: reference })).status, 201);
  await invoice.bankFinds(reference);
  await invoice.expectPaid(half, 1);
});

test("asks before recording a transfer the bank check already confirmed", async () => {
  const invoice = await setup();
  const reference = await invoice.start();
  await invoice.report(reference);
  await invoice.bankFinds(reference);
  await invoice.expectPaid(half, 1);

  assert.equal((await invoice.record()).code, "POSSIBLE_DUPLICATE");
  await invoice.expectPaid(half, 1);
  assert.equal((await invoice.record({ separatePayment: true })).status, 201);
  await invoice.expectPaid("15000000", 2);
});

test("holds a bank credit that matches a payment recorded by hand", async () => {
  for (const samePayment of [true, false]) {
    const invoice = await setup();
    const reference = await invoice.start();
    // Cover records saved before this protection existed, which carry no answer from the seller.
    assert.equal((await invoice.record({ separatePayment: true })).status, 201);
    await prisma.payment.updateMany({ where: { invoice: { publicToken: invoice.token } }, data: { declaredSeparate: false } });
    await invoice.report(reference);
    await invoice.bankFinds(reference);

    assert.equal(await invoice.state(reference), "REVIEW");
    await invoice.expectPaid(half, 1);
    assert.deepEqual(await invoice.report(reference), { status: 202, state: "AWAITING_CONFIRMATION" });
    assert.equal((await invoice.record({ transferReference: reference })).status, 409);

    assert.ok((await invoice.answer(reference, samePayment)).status < 300);
    assert.equal(await invoice.state(reference), "CONFIRMED");
    await invoice.expectPaid(samePayment ? half : "15000000", samePayment ? 1 : 2);
    assert.equal((await invoice.answer(reference, samePayment)).status, 409);
    await invoice.expectPaid(samePayment ? half : "15000000", samePayment ? 1 : 2);
  }
});

test("does not ask again after the seller said a payment is separate", async () => {
  const invoice = await setup();
  const reference = await invoice.start();
  await invoice.report(reference);
  assert.equal((await invoice.record({ separatePayment: true })).status, 201);
  await invoice.bankFinds(reference);
  await invoice.expectPaid("15000000", 2);
});

test("holds a credit when the seller confirmed the client's other reference", async () => {
  const invoice = await setup([10_000]);
  const installment = await invoice.start("NEXT_INSTALLMENT");
  const full = await invoice.start("FULL_BALANCE");
  assert.notEqual(installment, full);
  await invoice.report(full);
  assert.equal((await invoice.record({ amount: "15000000", transferReference: installment })).status, 201);
  await invoice.bankFinds(full, "15000000");
  assert.equal(await invoice.state(full), "REVIEW");
  await invoice.expectPaid("15000000", 1);
});

test("confirms two installments of the same amount without a question", async () => {
  const invoice = await setup();
  for (const [index, paid] of [half, "15000000"].entries()) {
    const reference = await invoice.start();
    // The client never pressed "I've transferred" for either one.
    assert.equal((await invoice.record({ transferReference: reference })).status, 201);
    await invoice.expectPaid(paid, index + 1);
  }
});

test("saves cash without a question", async () => {
  const invoice = await setup();
  await invoice.report(await invoice.start());
  assert.equal((await invoice.record({ method: "CASH" })).status, 201);
  await invoice.expectPaid(half, 1);
});

test("records simultaneous confirmations of one transfer once", async () => {
  const invoice = await setup();
  const reference = await invoice.start();
  await invoice.report(reference);
  await Promise.all([invoice.bankFinds(reference), invoice.record({ transferReference: reference }), invoice.record({ transferReference: reference })]);
  await invoice.expectPaid(half, 1);
});

test("repeating one request records one payment", async () => {
  const invoice = await setup();
  const requestId = randomUUID();
  assert.equal((await invoice.record({ requestId })).status, 201);
  assert.equal((await invoice.record({ requestId })).status, 200);
  await invoice.expectPaid(half, 1);
});

test("staff cannot confirm or answer for a payment", async () => {
  const invoice = await setup();
  const reference = await invoice.start();
  const staffId = await invoice.addStaff();
  assert.equal((await invoice.record({ transferReference: reference }, staffId)).status, 404);
  assert.equal((await invoice.answer(reference, true, staffId)).status, 404);
  await invoice.expectPaid("0", 0);
});

test("the history keeps the first time a client reports a transfer", async () => {
  const { token, start, report } = await setup();
  const reference = await start();
  await Promise.all([report(reference), report(reference)]);
  await report(reference);
  await report("MJM-0000000000000000");
  const events = await prisma.invoiceEvent.findMany({ where: { type: "TRANSFER_REPORTED", invoice: { publicToken: token } } });
  assert.deepEqual(events.map(({ metaJson }) => metaJson), [{ reference, amount: half }]);
});
