import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, beforeEach, test } from "node:test";

// These tests write records, so they only run against a database named explicitly for testing.
const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl) throw new Error("Set TEST_DATABASE_URL to a disposable, migrated PostgreSQL database.");
Object.assign(process.env, {
  DATABASE_URL: databaseUrl, AUTH_URL: "https://majemu.example", RESEND_API_KEY: "test",
  AUTH_EMAIL_FROM: "Majemu <hello@mail.majemu.example>", EMAIL_PROVIDER: "resend",
});

const { prisma } = await import("@/lib/prisma");
const { sendQueuedInvoiceEmails } = await import("@/lib/invoice-notifications");
const { sendEmail } = await import("@/lib/email");
const { getSettings, saveSettings } = await import("@/lib/settings");
const { settingsSchema } = await import("@/validations/admin");

type Email = { from: string; to: string[]; reply_to: string };
let sent: Email[] = [];
// Stand-in for Resend. No request leaves the machine.
globalThis.fetch = async (input, options) => {
  assert.equal(String(input), "https://api.resend.com/emails");
  sent.push(JSON.parse(String(options?.body)));
  return Response.json({ id: "1" });
};

beforeEach(async () => {
  sent = [];
  await prisma.settings.deleteMany();
  await prisma.notification.updateMany({ where: { status: "PENDING" }, data: { status: "CANCELED" } });
});
after(async () => {
  await prisma.settings.deleteMany();
  await prisma.$disconnect();
});

const address = () => `${randomUUID()}@example.com`;

/** Sends one email to a client and one to the owner, and returns where the replies to each would go. */
async function replies() {
  const owner = address(), client = address();
  const user = await prisma.user.create({ data: { email: owner, emailVerified: new Date() } });
  const { id: businessId } = await prisma.business.create({ data: { ownerId: user.id, name: "Ada Studio" } });
  const payload = { number: "INV-1", publicPath: "/api/public/invoices/x", subject: "Invoice", lines: ["Hello"] };
  const due = { businessId, channel: "EMAIL" as const, nextAttemptAt: new Date(), payload };
  await prisma.notification.createMany({ data: [{ ...due, recipient: client, event: "invoice_sent" }, { ...due, recipient: owner, event: "invoice_opened" }] });
  await sendQueuedInvoiceEmails(new Date());
  const to = (email: string) => sent.find((one) => one.to[0] === email)?.reply_to;
  return { owner, client: to(client), business: to(owner) };
}

test("replies come to Majemu until an admin sends them to the business", async () => {
  const before = await replies();
  assert.deepEqual([before.client, before.business], ["hello@getmajemu.com", "hello@getmajemu.com"]);
  assert.equal(sent[0].from, "Majemu <hello@mail.majemu.example>");

  await saveSettings({ ...(await getSettings()), repliesTo: "BUSINESS", contactEmail: "help@getmajemu.com", senderName: "Majemu Invoices" });
  const then = await replies();
  // Only a client's reply goes to the business. Its own replies still come to Majemu.
  assert.deepEqual([then.client, then.business], [then.owner, "help@getmajemu.com"]);

  sent = [];
  await sendEmail(address(), "Hi", "Hi");
  assert.equal(sent[0].from, "Majemu Invoices <hello@mail.majemu.example>");
  assert.equal(sent[0].reply_to, "help@getmajemu.com");
  assert.equal(await prisma.settings.count(), 1);
});

test("a name or address that would break our emails is refused", () => {
  const good = { repliesTo: "MAJEMU", contactEmail: " Hello@GetMajemu.com ", senderName: "Májẹ̀mú & Co", campaignEmailsADay: "40", invoiceEmailsADay: "50", legalName: "", registration: "", address: " 1 Marina,\r\nLagos " };
  assert.deepEqual([settingsSchema.parse(good).campaignEmailsADay, settingsSchema.parse(good).address], [40, "1 Marina, Lagos"]);
  for (const campaignEmailsADay of ["", "0", "1.5", "5000", "many"]) assert.equal(settingsSchema.safeParse({ ...good, campaignEmailsADay }).success, false, campaignEmailsADay);
  assert.equal(settingsSchema.parse(good).contactEmail, "hello@getmajemu.com");
  for (const senderName of ["", "  ", "A <x@y.com>", "A\r\nBcc: x@y.com", 'A"B', "x@y.com", "a".repeat(41)]) {
    assert.equal(settingsSchema.safeParse({ ...good, senderName }).success, false, senderName);
  }
  assert.equal(settingsSchema.safeParse({ ...good, contactEmail: "hello" }).success, false);
  assert.equal(settingsSchema.safeParse({ ...good, repliesTo: "ELSEWHERE" }).success, false);
  assert.equal(settingsSchema.safeParse({ ...good, adminEmails: "x@y.com" }).success, false);
});
