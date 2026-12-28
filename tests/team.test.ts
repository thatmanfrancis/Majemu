import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";

// These tests write records, so they only run against a database named explicitly for testing.
const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl) throw new Error("Set TEST_DATABASE_URL to a disposable, migrated PostgreSQL database.");
process.env.DATABASE_URL = databaseUrl;

const { prisma } = await import("@/lib/prisma");
const { addToTeam, cancelInvite, joinInvitedTeams } = await import("@/lib/team");
const { sameBank } = await import("@/lib/banks");
const { logoPath, logoUrlSchema, readLogo } = await import("@/validations/logo");

after(() => prisma.$disconnect());

const address = () => `${randomUUID()}@example.com`;
async function start() {
  const owner = await prisma.user.create({ data: { name: "Ada", email: address(), emailVerified: new Date() } });
  const { id } = await prisma.business.create({ data: { ownerId: owner.id, name: "Ada Studio" } });
  return { id, ownerId: owner.id, ownerEmail: owner.email! };
}
const person = (email: string, emailVerified: Date | null = new Date()) => prisma.user.create({ data: { email, emailVerified } });
const members = (businessId: string) => prisma.businessMember.findMany({ where: { businessId }, select: { userId: true, role: true, canRecordExpenses: true } });

test("someone without an account is emailed once, and joins when their email is confirmed", async () => {
  const { id, ownerId } = await start();
  const email = address();
  assert.equal((await addToTeam(id, ownerId, { email, role: "STAFF", canRecordExpenses: true })).status, 202);
  assert.equal((await addToTeam(id, ownerId, { email, role: "STAFF", canRecordExpenses: true })).status, 200);
  assert.equal(await prisma.notification.count({ where: { businessId: id, event: "team_invite", recipient: email } }), 1);
  assert.deepEqual(await members(id), []);

  const user = await person(email);
  const joined = await Promise.all([joinInvitedTeams(prisma, user.id, email.toUpperCase()), joinInvitedTeams(prisma, user.id, email)]);
  assert.equal(joined[0] + joined[1], 1);
  assert.deepEqual(await members(id), [{ userId: user.id, role: "STAFF", canRecordExpenses: true }]);
  assert.equal(await prisma.teamInvite.count({ where: { businessId: id } }), 0);
});

test("an account whose email isn't confirmed is invited, and a confirmed one is added", async () => {
  const { id, ownerId, ownerEmail } = await start();
  const unsure = await person(address(), null);
  const sure = await person(address());
  assert.equal((await addToTeam(id, ownerId, { email: unsure.email!, role: "ADMIN" })).status, 202);
  assert.equal((await addToTeam(id, ownerId, { email: sure.email!, role: "STAFF", canRecordExpenses: true })).status, 200);
  assert.deepEqual(await members(id), [{ userId: sure.id, role: "STAFF", canRecordExpenses: true }]);
  // Changing a role leaves the switch for expenses alone.
  await addToTeam(id, ownerId, { email: sure.email!, role: "ADMIN" });
  assert.deepEqual(await members(id), [{ userId: sure.id, role: "ADMIN", canRecordExpenses: true }]);
  assert.equal((await addToTeam(id, ownerId, { email: ownerEmail, role: "STAFF" })).status, 409);
  assert.equal((await addToTeam(id, sure.id, { email: address(), role: "STAFF" })).status, 404);
});

test("a cancelled invite does nothing, and only the owner can cancel one", async () => {
  const { id, ownerId } = await start();
  const email = address();
  await addToTeam(id, ownerId, { email, role: "ADMIN" });
  const invite = await prisma.teamInvite.findFirstOrThrow({ where: { businessId: id } });
  assert.equal(await cancelInvite(id, (await start()).ownerId, invite.id), false);
  assert.equal(await cancelInvite(id, ownerId, invite.id), true);
  assert.equal((await prisma.notification.findFirstOrThrow({ where: { businessId: id } })).status, "CANCELED");
  assert.equal(await joinInvitedTeams(prisma, (await person(email)).id, email), 0);
  assert.deepEqual(await members(id), []);
});

test("invites stop at the day's limit", async () => {
  const { id, ownerId } = await start();
  for (let sent = 0; sent < 20; sent++) assert.equal((await addToTeam(id, ownerId, { email: address(), role: "STAFF" })).status, 202);
  assert.equal((await addToTeam(id, ownerId, { email: address(), role: "STAFF" })).status, 429);
});

test("a logo has to be a picture, and its address has to be ours or https", async () => {
  const send = (type: string, bytes: number[]) => readLogo(new Request("http://localhost", { method: "POST", headers: { "Content-Type": type }, body: new Uint8Array(bytes) }));
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1];
  assert.equal((await send("image/png", png)).ok, true);
  for (const [type, bytes, status] of [["image/png", [1, 2, 3], 422], ["image/svg+xml", png, 415], ["image/png", [...png, ...Array(1024 * 1024).fill(0)], 413]] as const) {
    const answer = await send(type, [...bytes]);
    assert.equal(!answer.ok && answer.response.status, status);
  }
  for (const good of [logoPath("cmy7fmx8w000pz07dzyr7ggip"), "https://example.com/logo.png"]) assert.equal(logoUrlSchema.safeParse(good).success, true);
  for (const bad of ["/api/public/logos/../../auth", "//example.com/a.png", "http://example.com/a.png", "javascript:alert(1)"]) assert.equal(logoUrlSchema.safeParse(bad).success, false);
});

test("either code for a bank is that bank", () => {
  assert.equal(sameBank("999992", "100004"), true);
  assert.equal(sameBank("058", "058"), true);
  assert.equal(sameBank("058", "057"), false);
  assert.equal(sameBank("999992", "100033"), false);
});
