import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";

const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl) throw new Error("Set TEST_DATABASE_URL to a disposable, migrated PostgreSQL database.");
process.env.DATABASE_URL = databaseUrl;

const { prisma } = await import("@/lib/prisma");
const { currentFinancialMonth, getMonthlyFlow, getSpending } = await import("@/lib/financial-overview");
const { countNeeds, getClients, getHome, getInvoiceFigures } = await import("@/lib/dash/data");
const { moveBetween } = await import("@/components/dash/places");
const { lagosToday } = await import("@/lib/recurring-invoices");

after(() => prisma.$disconnect());

const inDays = (days: number) => new Date(lagosToday(new Date()).getTime() + days * 86_400_000);

async function setup() {
  const user = await prisma.user.create({ data: { email: `${randomUUID()}@example.com`, emailVerified: new Date() } });
  const business = await prisma.business.create({ data: { ownerId: user.id, name: "Ada Studio" } });
  const client = async (name: string) => (await prisma.client.create({ data: { businessId: business.id, name } })).id;
  let number = 0;
  const invoice = (clientId: string, total: bigint, more: object = {}) =>
    prisma.invoice.create({ data: {
      businessId: business.id, clientId, number: `INV-${++number}`, status: "SENT", issueDate: new Date("2026-01-01"),
      subtotal: total, total, balance: total, ...more,
    } });
  const pay = (invoiceId: string, amount: bigint, at: string, currency = "NGN") =>
    prisma.payment.create({ data: { invoiceId, amount, currency, method: "TRANSFER", status: "SUCCESS", paidAt: new Date(at) } });
  const spend = (amount: bigint, on: string, category: string, more: object = {}) =>
    prisma.expense.create({ data: { businessId: business.id, amount, currency: "NGN", incurredOn: new Date(on), vendor: "Tunde", category, ...more } });
  return { user, business, client, invoice, pay, spend };
}

test("months follow Lagos time, count refunds as money out and keep quiet months", async () => {
  const { user, business, client, invoice, pay, spend } = await setup();
  const { id } = await invoice(await client("Bello"), 100_000n);
  // Half past midnight on 1 March in Lagos is still February in UTC.
  await pay(id, 5_000n, "2026-02-28T23:30:00Z");
  const january = await pay(id, 7_000n, "2026-01-10T09:00:00Z");
  await pay(id, 9_000n, "2026-01-10T09:00:00Z", "USD");
  await prisma.paymentRefund.create({ data: { paymentId: january.id, amount: 1_000n, status: "SUCCEEDED", completedAt: new Date("2026-03-05T09:00:00Z") } as never });
  await spend(2_000n, "2026-03-31", "Printing");
  await spend(4_000n, "2026-03-31", "Printing", { voidedAt: new Date() });

  assert.deepEqual(await getMonthlyFlow(business.id, user.id, "2026-01", "2026-03", "NGN"), [
    { month: "2026-01", moneyIn: "7000", moneyOut: "0" },
    { month: "2026-02", moneyIn: "0", moneyOut: "0" },
    { month: "2026-03", moneyIn: "5000", moneyOut: "3000" },
  ]);
});

test("spending joins categories that differ only in capitals or spaces", async () => {
  const { user, business, spend } = await setup();
  await spend(1_000n, "2026-03-01", "Transport");
  await spend(3_000n, "2026-03-02", "software ");
  await spend(2_000n, "2026-03-03", "Software");
  const rows = await getSpending(business.id, user.id, "2026-03", "NGN");
  assert.deepEqual(rows?.map(({ category, amount }) => [category.toLowerCase(), amount]), [["software", "5000"], ["transport", "1000"]]);
});

test("someone outside the business gets no figures", async () => {
  const { business } = await setup();
  const { user: stranger } = await setup();
  assert.equal(await getMonthlyFlow(business.id, stranger.id, "2026-01", "2026-03", "NGN"), null);
  assert.equal(await getSpending(business.id, stranger.id, "2026-03", "NGN"), null);
});

test("what is owed is split into late, the next 7 days and later, part by part", async () => {
  const { user, business, client, invoice } = await setup();
  const bello = await client("Bello");
  const zuma = await client("Zuma");
  await invoice(bello, 10_000n, { dueDate: inDays(-3) });
  await invoice(bello, 5_000n, { dueDate: inDays(7) });
  await invoice(bello, 8_000n, { currency: "USD", dueDate: inDays(-9) });
  await invoice(zuma, 30_000n, { installments: { create: [
    { position: 1, title: "Deposit", amount: 15_000n, dueDate: inDays(8) },
    { position: 2, title: "Delivery", amount: 15_000n, dueDate: inDays(-1), requiresRelease: true },
  ] } });

  const { owed } = await getHome(business.id, user.id, "2026-03", "NGN");
  assert.deepEqual([owed.total, owed.late, owed.soon, owed.later], [45_000n, 10_000n, 5_000n, 30_000n]);
  assert.deepEqual(owed.clients.map(({ name, amount, late, days }) => [name, amount, late, days]), [["Zuma", 30_000n, 0n, 0], ["Bello", 15_000n, 10_000n, 3]]);

  // The number beside Home is the length of the list on it: two late invoices and one draft.
  await invoice(zuma, 1_000n, { status: "DRAFT", dueDate: inDays(-20) });
  const { transfers, late, drafts } = await getHome(business.id, user.id, "2026-03", "NGN");
  assert.equal(await countNeeds(business.id), 3);
  assert.equal(transfers.length + late.length + drafts.length, 3);
});

test("pages slide the way the person is going", () => {
  const order = ["/desk", "/desk/invoices", "/desk/money", "/desk/quotes", "/desk/clients"];
  const move = (from: string, to: string) => moveBetween(from, to, order);
  assert.equal(move("/desk", "/desk/money"), "right");
  assert.equal(move("/desk/money", "/desk/invoices"), "left");
  assert.equal(move("/desk", "/desk/invoices/abc"), "in");
  assert.equal(move("/desk/invoices/abc", "/desk/invoices"), "out");
  assert.equal(move("/desk/money", "/desk/clients"), "right");
  assert.equal(move("/desk/clients", "/desk"), "left");
});

test("how fast clients pay counts Lagos days from sending, and compares with the last due date", async () => {
  const { business, client, invoice } = await setup();
  const ada = await client("Ada");
  const paid = (sentAt: string, paidAt: string, more: object = {}) =>
    invoice(ada, 1_000n, { status: "PAID", amountPaid: 1_000n, balance: 0n, sentAt: new Date(sentAt), paidAt: new Date(paidAt), dueDate: new Date("2026-03-10"), ...more });
  // Half past midnight on the 11th in Lagos is a day late, though it's still the 10th in UTC.
  await paid("2026-03-01T09:00:00Z", "2026-03-10T23:30:00Z");
  await paid("2026-03-01T09:00:00Z", "2026-03-05T09:00:00Z");
  await paid("2026-03-01T09:00:00Z", "2026-03-30T09:00:00Z", { installments: { create: [
    { position: 1, title: "Deposit", amount: 500n, dueDate: new Date("2026-03-02") },
    { position: 2, title: "Delivery", amount: 500n, dueDate: new Date("2026-03-30") },
  ] } });
  await paid("2026-03-01T09:00:00Z", "2026-03-30T09:00:00Z");
  await paid("2026-03-05T09:00:00Z", "2026-03-01T09:00:00Z", { dueDate: null });
  await paid("2026-03-01T09:00:00Z", "2026-03-30T09:00:00Z", { currency: "USD" });
  await invoice(ada, 4_000n, { dueDate: inDays(-2) });

  const { owed, speed } = await getInvoiceFigures(business.id, "NGN");
  assert.deepEqual(owed, { total: 4_000n, late: 4_000n, soon: 0n, later: 0n });
  assert.deepEqual(speed, { paid: 5, days: 14, onTime: 2, week: 1, longer: 1 });
});

test("clients show what they paid by Lagos year, less refunds, what they owe and how soon they pay", async () => {
  const { business, client, invoice, pay } = await setup();
  const year = Number(currentFinancialMonth().slice(0, 4));
  const ada = await client("Ada");
  const bello = await client("Bello");
  await client("Chidi");
  const settled = await invoice(ada, 9_000n, {
    status: "PAID", amountPaid: 9_000n, balance: 0n, sentAt: new Date("2026-03-01T09:00:00Z"), paidAt: new Date("2026-03-05T09:00:00Z"),
  });
  // Half past midnight on 1 January in Lagos is still last year in UTC.
  const first = await pay(settled.id, 6_000n, `${year - 1}-12-31T23:30:00Z`);
  await pay(settled.id, 3_000n, `${year - 1}-06-01T09:00:00Z`);
  await pay(settled.id, 5_000n, `${year}-01-02T09:00:00Z`, "USD");
  await prisma.paymentRefund.create({ data: { paymentId: first.id, amount: 1_000n, status: "SUCCEEDED", completedAt: new Date(`${year}-01-03T09:00:00Z`) } as never });
  await invoice(bello, 4_000n, { dueDate: inDays(-2) });
  await invoice(bello, 2_000n, { dueDate: inDays(5) });

  const { clients, owed } = await getClients(business.id, "NGN", true);
  assert.equal(owed, 6_000n);
  assert.deepEqual(clients.map(({ name, billed, owes, late, days, paid }) => [name, billed, owes, late, days, paid.this, paid.last, paid.all]), [
    ["Ada", true, 0n, 0, 4, 5_000n, 3_000n, 8_000n],
    ["Bello", true, 6_000n, 2, null, 0n, 0n, 0n],
    ["Chidi", false, 0n, 0, null, 0n, 0n, 0n],
  ]);
  // Staff see who owes, but not what came in.
  const { clients: seen } = await getClients(business.id, "NGN", false);
  assert.ok(seen.every(({ paid, days }) => paid.all === 0n && days === null));
  assert.equal(seen[1].owes, 6_000n);
});
