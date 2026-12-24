import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";

// These tests write records, so they only run against a database named explicitly for testing.
const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl) throw new Error("Set TEST_DATABASE_URL to a disposable, migrated PostgreSQL database.");
process.env.DATABASE_URL = databaseUrl;

const { prisma } = await import("@/lib/prisma");
const { saveInvoiceDraft } = await import("@/lib/invoices");
const { cancelInvoice, getSharedInvoice, publishInvoice } = await import("@/lib/invoice-sharing");
const { queueDueReminders } = await import("@/lib/invoice-notifications");
const { generateRecurringInvoices } = await import("@/lib/recurring-invoices");
const { plannedReminders } = await import("@/lib/reminder-schedule");
const { invoiceDraftSchema } = await import("@/validations/invoices");

after(() => prisma.$disconnect());

const now = new Date("2030-01-01T10:00:00Z");
const on = (date: string) => new Date(date);
const times = (reminders: { scheduledAt: Date }[]) => reminders.map(({ scheduledAt }) => scheduledAt.toISOString()).sort();

async function draft(fields: object, email: string | null = "client@example.com") {
  const user = await prisma.user.create({ data: { email: `${randomUUID()}@example.com`, emailVerified: new Date() } });
  const business = await prisma.business.create({ data: { ownerId: user.id, name: "Ada Studio" } });
  const client = await prisma.client.create({ data: { businessId: business.id, name: "Client", email } });
  const saved = await saveInvoiceDraft(business.id, user.id, invoiceDraftSchema.parse({
    clientId: client.id, issueDate: "2030-01-01", items: [{ description: "Retainer", qty: "1", unitPrice: "15000000" }], ...fields,
  }));
  assert.ok("invoice" in saved && saved.invoice);
  return { businessId: business.id, userId: user.id, invoiceId: saved.invoice.id };
}

test("reminders go out at 9 AM Lagos time, days before the due date", () => {
  const planned = plannedReminders({ dueDate: on("2030-01-10"), reminderDaysBefore: [2, 1], installments: [] }, now);
  assert.deepEqual(times(planned), ["2030-01-08T08:00:00.000Z", "2030-01-09T08:00:00.000Z"]);
  assert.ok(planned.every(({ installmentId }) => installmentId === null));
});

test("days that have passed are skipped", () => {
  const planned = plannedReminders({ dueDate: on("2030-01-03"), reminderDaysBefore: [2, 1], installments: [] }, now);
  assert.deepEqual(times(planned), ["2030-01-02T08:00:00.000Z"]);
});

test("dated installments get their own reminders and share one on the same day", () => {
  const part = (id: string, dueDate: string | null, requiresRelease = false) => ({ id, dueDate: dueDate ? on(dueDate) : null, requiresRelease });
  const planned = plannedReminders({
    dueDate: on("2030-03-01"), reminderDaysBefore: [2, 1],
    installments: [part("a", "2030-01-10"), part("b", "2030-01-11"), part("c", "2030-01-20", true), part("d", null)],
  }, now);
  assert.deepEqual(planned.map(({ scheduledAt, installmentId }) => [scheduledAt.toISOString().slice(0, 10), installmentId]).sort(), [
    ["2030-01-08", "a"], ["2030-01-09", null], ["2030-01-10", "b"],
  ]);
});

test("a draft rejects repeated days, zero days and reminders with no due date", () => {
  const check = (fields: object) => invoiceDraftSchema.safeParse({
    clientId: "c", issueDate: "2030-01-01", dueDate: "2030-01-10", items: [{ description: "Work", qty: "1", unitPrice: "100" }], ...fields,
  }).success;
  assert.equal(check({ reminderDaysBefore: [2, 1] }), true);
  assert.equal(check({}), true);
  assert.equal(check({ reminderDaysBefore: [2, 2] }), false);
  assert.equal(check({ reminderDaysBefore: [0] }), false);
  assert.equal(check({ reminderDaysBefore: [2], dueDate: null }), false);
});

test("publishing schedules once, and a paid invoice gets no reminder", async () => {
  const { businessId, userId, invoiceId } = await draft({ dueDate: "2030-01-10", reminderDaysBefore: [2] });
  await publishInvoice(businessId, invoiceId, userId);
  await publishInvoice(businessId, invoiceId, userId);
  const reminders = await prisma.reminder.findMany({ where: { invoiceId } });
  assert.deepEqual(times(reminders), ["2030-01-08T08:00:00.000Z"]);
  assert.equal(reminders[0].recipient, "client@example.com");

  await prisma.invoice.update({ where: { id: invoiceId }, data: { status: "PAID", balance: 0n } });
  await queueDueReminders(on("2030-01-08T09:00:00Z"));
  assert.equal((await prisma.reminder.findFirstOrThrow({ where: { invoiceId } })).status, "CANCELED");
  assert.equal(await prisma.notification.count({ where: { invoiceId } }), 0);
});

test("no reminders by default, for a quote, or without a client email", async () => {
  for (const [fields, email] of [
    [{ dueDate: "2030-01-10" }, "client@example.com"],
    [{ dueDate: "2030-01-10", reminderDaysBefore: [2], type: "QUOTE" }, "client@example.com"],
    [{ dueDate: "2030-01-10", reminderDaysBefore: [2] }, null],
  ] as const) {
    const { businessId, userId, invoiceId } = await draft(fields, email);
    assert.equal((await publishInvoice(businessId, invoiceId, userId)).status, 200);
    assert.equal(await prisma.reminder.count({ where: { invoiceId } }), 0);
  }
});

test("every monthly invoice gets its own reminders", async () => {
  const { businessId, invoiceId } = await draft({ dueDate: "2030-01-10", reminderDaysBefore: [2, 1] });
  const series = await prisma.recurringInvoice.create({ data: { businessId, templateId: invoiceId, nextIssueDate: on("2030-01-01"), anchorDay: 1 } });
  await generateRecurringInvoices(on("2030-01-01T10:00:00Z"));
  await generateRecurringInvoices(on("2030-02-01T10:00:00Z"));
  await generateRecurringInvoices(on("2030-02-01T11:00:00Z"));

  const invoices = await prisma.invoice.findMany({ where: { recurringId: series.id }, orderBy: { issueDate: "asc" }, include: { reminders: true } });
  assert.deepEqual(invoices.map(({ reminders }) => times(reminders)), [
    ["2030-01-08T08:00:00.000Z", "2030-01-09T08:00:00.000Z"],
    ["2030-02-08T08:00:00.000Z", "2030-02-09T08:00:00.000Z"],
  ]);
  const queuedBefore = await prisma.notification.count({ where: { invoiceId: invoices[1].id, event: "payment_reminder" } });
  await queueDueReminders(on("2030-02-08T08:05:00Z"));
  assert.equal(await prisma.notification.count({ where: { invoiceId: invoices[1].id, event: "payment_reminder" } }) - queuedBefore, 1);
});

test("cancelling closes an unpaid invoice and stops its reminders", async () => {
  const { businessId, userId, invoiceId } = await draft({ dueDate: "2099-01-10", reminderDaysBefore: [1] });
  await publishInvoice(businessId, invoiceId, userId);
  const { publicToken } = await prisma.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
  assert.ok(await getSharedInvoice(publicToken));

  assert.equal((await cancelInvoice(businessId, invoiceId, "someone-else")).status, 404);
  assert.equal((await cancelInvoice(businessId, invoiceId, userId)).status, 200);
  assert.equal(await getSharedInvoice(publicToken), null);
  assert.deepEqual((await prisma.reminder.findMany({ where: { invoiceId } })).map(({ status }) => status), ["CANCELED"]);
});

test("an invoice with a payment can't be cancelled", async () => {
  const { businessId, userId, invoiceId } = await draft({});
  await publishInvoice(businessId, invoiceId, userId);
  await prisma.payment.create({ data: { invoiceId, amount: 100n, currency: "NGN", method: "CASH", status: "SUCCESS" } });
  assert.equal((await cancelInvoice(businessId, invoiceId, userId)).status, 409);
});
