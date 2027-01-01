import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, beforeEach, test } from "node:test";

// These tests write records, so they only run against a database named explicitly for testing.
const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl) throw new Error("Set TEST_DATABASE_URL to a disposable, migrated PostgreSQL database.");
Object.assign(process.env, {
  DATABASE_URL: databaseUrl, AUTH_URL: "https://majemu.example", AUTH_SECRET: "s".repeat(32), RESEND_API_KEY: "test",
  AUTH_EMAIL_FROM: "Majemu <hello@mail.majemu.example>", EMAIL_PROVIDER: "resend",
});

const { prisma } = await import("@/lib/prisma");
const { countReaders, pauseCampaign, saveCampaign, sendCampaigns, sendMessage, sendTest, startCampaign } = await import("@/lib/campaigns");
const { isUnsubscribeLink, unsubscribe } = await import("@/lib/unsubscribe");
const { joinWaitlist } = await import("@/lib/waitlist");
const { removeFromWaitlist } = await import("@/lib/admin/changes");
const { getSettings, saveSettings } = await import("@/lib/settings");
const { writeLetter } = await import("@/lib/email/letter");
const { campaignSchema, messageSchema } = await import("@/validations/admin");

type Email = { to: string[]; subject: string; text: string; html: string; headers?: Record<string, string>; attachments?: { content: string; content_id: string }[] };
let sent: Email[] = [];
let answer = 200;
// Stand-in for Resend. No request leaves the machine.
globalThis.fetch = async (input, options) => {
  assert.equal(String(input), "https://api.resend.com/emails");
  if (answer !== 200) return new Response(null, { status: answer });
  sent.push(JSON.parse(String(options?.body)));
  return Response.json({ id: "1" });
};

const clear = async () => {
  await prisma.campaign.deleteMany();
  await prisma.emailPicture.deleteMany();
  await prisma.emailOptOut.deleteMany();
  await prisma.settings.deleteMany();
  await prisma.waitlistEntry.deleteMany();
  await prisma.notification.updateMany({ where: { status: "PENDING" }, data: { status: "CANCELED" } });
  // Other tests leave accounts behind, and campaigns only go to confirmed ones.
  await prisma.user.updateMany({ data: { emailVerified: null } });
};
beforeEach(async () => {
  sent = [];
  answer = 200;
  await clear();
});
after(async () => {
  await clear();
  await prisma.$disconnect();
});

const address = (name: string) => `${name.toLowerCase()}-${randomUUID()}@example.com`;
const waiting = (name: string, email = address(name)) => prisma.waitlistEntry.create({ data: { name: `${name} Obi`, email, country: "Nigeria", role: "FREELANCER", useCase: "x" } });
const account = (name: string, data: { email?: string; emailVerified?: Date | null; closedAt?: Date } = {}) => prisma.user.create({ data: { name, email: address(name), emailVerified: new Date(), ...data } });
const draft = { subject: "News, {name}", body: "Hi {name},\n\nWe open soon.", pictureId: null, audience: "EVERYONE" as const, aboutLaunch: true };
async function start(change: Partial<Parameters<typeof saveCampaign>[1]> = {}) {
  const saved = await saveCampaign(null, { ...draft, ...change });
  assert.ok("id" in saved);
  assert.equal((await startCampaign(saved.id)).status, 200);
  return saved.id;
}
const status = async (id: string) => (await prisma.campaign.findUniqueOrThrow({ where: { id } })).status;
const to = () => sent.map(({ to }) => to[0]).sort();
const token = (email: Email) => new URL(email.headers!["List-Unsubscribe"].slice(1, -1)).searchParams.get("t")!;

test("everyone gets one email each, and closed, unconfirmed and unsubscribed people get none", async () => {
  const both = await account("Both");
  await waiting("Both", both.email!.toUpperCase());
  const ada = await waiting("Ada"), bola = await account("Bola"), gone = await waiting("Gone");
  const closed = await account("Closed", { closedAt: new Date() });
  await waiting("Closed", closed.email!);
  await account("Unsure", { emailVerified: null });
  await prisma.emailOptOut.create({ data: { email: gone.email } });
  assert.deepEqual([await countReaders("WAITLIST", true), await countReaders("ACCOUNTS", true), await countReaders("EVERYONE", true)], [3, 2, 3]);

  const id = await start();
  assert.equal((await sendCampaigns(new Date())).sent, 3);
  assert.deepEqual(to(), [ada.email, bola.email, both.email].sort());
  assert.equal(await status(id), "SENT");
  const [email] = sent.filter(({ to }) => to[0] === ada.email);
  assert.equal(email.subject, "News, Ada");
  assert.match(email.text, /^Hi Ada,\n\nWe open soon\.\n\n--\nYou get this because you joined the Majemu waitlist\./);
  assert.equal(email.headers!["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  assert.ok(!JSON.stringify(email.headers).includes(ada.email));

  await sendCampaigns(new Date());
  assert.equal(sent.length, 3);
  assert.equal((await startCampaign(id)).status, 409);
  assert.equal((await saveCampaign(id, draft)).status, 409);
});

test("news that isn't about the launch skips people who only agreed to that", async () => {
  await waiting("Early");
  const email = address("Late"), person = await account("Bola");
  await joinWaitlist({ name: "Late Obi", email, country: "Nigeria", role: "OTHER", useCase: "x" });
  assert.deepEqual([await countReaders("WAITLIST", true), await countReaders("WAITLIST", false), await countReaders("EVERYONE", false)], [2, 1, 2]);
  await start({ aboutLaunch: false });
  await sendCampaigns(new Date());
  assert.deepEqual(to(), [email, person.email].sort());
});

test("the daily limit holds the rest back, and unsubscribing or leaving works halfway", async () => {
  await saveSettings({ ...(await getSettings()), campaignEmailsADay: 1 });
  const people = [await waiting("One"), await waiting("Two"), await waiting("Three"), await waiting("Four")];
  const id = await start();
  const now = new Date();
  assert.equal((await sendCampaigns(now)).sent, 1);
  assert.equal((await sendCampaigns(new Date())).sent, 0);

  await saveSettings({ ...(await getSettings()), campaignEmailsADay: 100 });
  const left = people.filter(({ email }) => email !== sent[0].to[0]);
  await prisma.emailOptOut.create({ data: { email: left[0].email } });
  await removeFromWaitlist(left[1].id);
  assert.deepEqual(await sendCampaigns(new Date()), { sent: 1, failed: 0, skipped: 2 });
  assert.equal(sent[1].to[0], left[2].email);
  assert.equal(await status(id), "SENT");
});

test("an unsubscribe link works once it is real, and stops the next campaign", async () => {
  const ada = await waiting("Ada");
  await start();
  await sendCampaigns(new Date());
  const real = token(sent[0]);
  for (const fake of ["", "x", real.slice(0, -2), `${randomUUID()}.${real.split(".")[1]}`, `${real}.x`]) assert.equal(await unsubscribe(fake), false);
  assert.equal(await countReaders("WAITLIST", true), 1);
  assert.equal(await isUnsubscribeLink(real), true);
  assert.equal(await countReaders("WAITLIST", true), 1, "opening the page alone changes nothing");
  assert.equal(await unsubscribe(real), true);
  assert.equal(await unsubscribe(real), true);
  assert.deepEqual((await prisma.emailOptOut.findMany()).map(({ email }) => email), [ada.email]);
  const again = await saveCampaign(null, draft);
  assert.ok("id" in again);
  assert.equal((await startCampaign(again.id)).status, 409);
  // A message written to one person is not a campaign.
  assert.equal((await sendMessage({ subject: "Hi", body: "Hi", pictureId: null, to: { kind: "waitlist", id: ada.id }, requestId: randomUUID() })).status, 200);
});

test("campaigns wait for invoices, for a pause, and for Resend's limit", async () => {
  await waiting("Ada");
  await waiting("Bola");
  const id = await start();
  await pauseCampaign(id, true);
  assert.equal((await sendCampaigns(new Date())).sent, 0);
  assert.equal(await status(id), "PAUSED");
  await pauseCampaign(id, false);

  const owner = await account("Owner");
  const business = await prisma.business.create({ data: { ownerId: owner.id, name: "Shop" } });
  const invoice = await prisma.notification.create({ data: { businessId: business.id, channel: "EMAIL", event: "invoice_sent", payload: {}, recipient: "x@example.com", nextAttemptAt: new Date(Date.now() - 1000) } });
  assert.equal((await sendCampaigns(new Date())).sent, 0);
  await prisma.notification.delete({ where: { id: invoice.id } });

  answer = 429;
  assert.deepEqual(await sendCampaigns(new Date()), { sent: 0, failed: 0, skipped: 0 });
  answer = 200;
  assert.equal((await sendCampaigns(new Date())).sent, 0);
  assert.equal((await sendCampaigns(new Date(Date.now() + 61 * 60_000))).sent, 2);
});

test("an email that keeps failing is given up, and the campaign still ends", async () => {
  await waiting("Ada");
  const id = await start();
  answer = 500;
  for (let hours = 0; hours < 3; hours++) await sendCampaigns(new Date(Date.now() + hours * 3_600_000));
  assert.equal(await status(id), "SENT");
  assert.equal(await prisma.campaignEmail.count({ where: { campaignId: id, status: "FAILED" } }), 1);
});

test("a message and a test carry the picture, and unused pictures are deleted", async () => {
  const ada = await waiting("Ada");
  const picture = await prisma.emailPicture.create({ data: { contentType: "image/png", bytes: new Uint8Array([1, 2, 3]), createdAt: new Date(Date.now() - 2 * 86_400_000) } });
  const message = { to: { kind: "waitlist" as const, id: ada.id }, requestId: randomUUID(), subject: "Hello", body: "Hi {name}", pictureId: picture.id };
  assert.deepEqual(await sendMessage(message), { status: 200, message: "Sent to Ada Obi." });
  assert.equal(sent[0].attachments![0].content, "AQID");
  assert.match(sent[0].html, /src="cid:picture"/);
  assert.ok(!sent[0].text.includes("Unsubscribe"));
  assert.equal((await sendMessage({ ...message, to: { kind: "account", id: "gone" } })).status, 404);
  assert.equal((await sendMessage({ ...message, pictureId: "gone" })).status, 422);
  answer = 500;
  assert.equal((await sendMessage(message)).status, 502);
  answer = 200;

  const saved = await saveCampaign(null, { ...draft, pictureId: picture.id });
  assert.ok("id" in saved);
  await sendTest(saved.id, { name: "Tolu", email: "tolu@example.com" }, randomUUID());
  assert.deepEqual([sent[1].to[0], sent[1].subject, sent[1].attachments!.length], ["tolu@example.com", "Test: News, Tolu", 1]);
  await sendCampaigns(new Date());
  assert.equal(await prisma.emailPicture.count(), 1);
  await prisma.campaign.deleteMany();
  await sendCampaigns(new Date());
  assert.equal(await prisma.emailPicture.count(), 0);
});

test("what someone types can't become HTML, and links work", () => {
  const { html } = writeLetter({ body: '<script>alert(1)</script> see https://getmajemu.com/a?b=1&c="x.', name: null, footer: null });
  assert.ok(!html.includes("<script>"));
  assert.match(html, /<a href="https:\/\/getmajemu\.com\/a\?b=1&amp;c="/);
  assert.match(writeLetter({ body: "Hi {name}", name: null }).text, /^Hi there$/);
  assert.equal(campaignSchema.parse({ ...draft, subject: "One\nBcc: x" }).subject, "One Bcc: x");
  assert.equal(messageSchema.safeParse({ subject: "Hi", pictureId: null, to: { kind: "waitlist", id: "1" }, requestId: randomUUID(), body: " " }).success, false);
});
