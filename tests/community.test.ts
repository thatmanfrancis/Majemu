import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";

// These tests write records, so they only run against a database named explicitly for testing.
const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl) throw new Error("Set TEST_DATABASE_URL to a disposable, migrated PostgreSQL database.");
process.env.DATABASE_URL = databaseUrl;

const { prisma } = await import("@/lib/prisma");
const { addCoin, readBoard, suggestIdea, takeCoin } = await import("@/lib/community");
const { communityIdeaSchema } = await import("@/validations/community");

const made: string[] = [];
after(async () => {
  await prisma.communityIdea.deleteMany({ where: { id: { in: made } } });
  await prisma.$disconnect();
});

async function idea(publishedAt: Date | null = new Date()) {
  const { id } = await prisma.communityIdea.create({ data: { title: "Test idea", publishedAt } });
  made.push(id);
  return id;
}
const visitor = (networkHash: string | null = null) => ({ visitorId: randomUUID(), networkHash });
const seen = async (id: string, visitorId: string | null = null) => (await readBoard(visitorId)).ideas.find((item) => item.id === id);

test("a visitor has three coins, even when more arrive together, and can take them back", async () => {
  const id = await idea(), other = await idea(), who = visitor();
  const statuses = (await Promise.all(Array.from({ length: 6 }, () => addCoin(id, who)))).map(({ status }) => status).sort();
  assert.deepEqual(statuses, [200, 200, 200, 409, 409, 409]);
  assert.deepEqual(await seen(id, who.visitorId), { id, title: "Test idea", coins: 3, mine: 3 });
  assert.equal((await takeCoin(id, who.visitorId)).left, 1);
  assert.equal((await addCoin(other, who)).status, 200);
  assert.equal((await readBoard(who.visitorId)).left, 0);
  assert.equal((await seen(other))?.mine, 0);
});

test("a visitor can't take someone else's coin", async () => {
  const id = await idea();
  await addCoin(id, visitor());
  assert.equal((await takeCoin(id, randomUUID())).left, 3);
  assert.equal((await seen(id))?.coins, 1);
});

test("the tallest pile comes first", async () => {
  const short = await idea(), tall = await idea();
  await addCoin(tall, visitor());
  const order = (await readBoard(null)).ideas.map(({ id }) => id);
  assert.ok(order.indexOf(tall) < order.indexOf(short));
});

test("taking an idea off the page gives its coins back", async () => {
  const id = await idea(), other = await idea(), who = visitor();
  for (let coin = 0; coin < 3; coin++) await addCoin(id, who);
  await prisma.communityIdea.update({ where: { id }, data: { publishedAt: null } });
  assert.equal((await addCoin(id, who)).status, 404);
  assert.equal((await readBoard(who.visitorId)).left, 3);
  assert.equal((await addCoin(other, who)).status, 200);
});

test("a suggestion waits to be published, and stops at five a day", async () => {
  const who = visitor();
  for (let sent = 0; sent < 5; sent++) assert.equal((await suggestIdea("Send invoices in dollars", who)).status, 201);
  assert.equal((await suggestIdea("One more", who)).status, 429);
  const saved = await prisma.communityIdea.findMany({ where: { visitorId: who.visitorId } });
  made.push(...saved.map(({ id }) => id));
  assert.equal(saved.length, 5);
  assert.equal(await seen(saved[0].id, who.visitorId), undefined);
});

test("one network can't flood a pile, and its address is forgotten after a day", async () => {
  const id = await idea(), network = randomUUID();
  await prisma.communityCoin.createMany({ data: Array.from({ length: 90 }, () => ({ visitorId: randomUUID(), slot: 1, ideaId: id, networkHash: network })) });
  assert.equal((await addCoin(id, visitor(network))).status, 429);
  await prisma.communityCoin.updateMany({ where: { networkHash: network }, data: { createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000) } });
  assert.equal((await addCoin(id, visitor(network))).status, 200);
  assert.equal(await prisma.communityCoin.count({ where: { networkHash: network } }), 1);
});

test("links, phone and account numbers are turned away", () => {
  const accepts = (title: string) => communityIdeaSchema.safeParse({ title }).success;
  for (const title of ["Send invoices in dollars", "Remind clients 3 days before. Then again"]) assert.ok(accepts(title), title);
  for (const title of ["See https://x.y", "go to cheap.ng now", "mail me@site.com", "Pay 0123456789", "call 0803 123 4567", "ok", "a".repeat(81)])
    assert.equal(accepts(title), false, title);
});
