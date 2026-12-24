import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";

// These tests write records, so they only run against a database named explicitly for testing.
const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl) throw new Error("Set TEST_DATABASE_URL to a disposable, migrated PostgreSQL database.");
process.env.DATABASE_URL = databaseUrl;

const { prisma } = await import("@/lib/prisma");
const { addPost, deletePost, listComments, reportPost, setLike } = await import("@/lib/community");
const { communityPostSchema } = await import("@/validations/community");

after(() => prisma.$disconnect());

const post = (visitorId: string, parentId?: string) => addPost({ visitorId, networkHash: null, name: "Ada", body: "Clients pay in bits", parentId });
async function comment(visitorId: string = randomUUID()) {
  const result = await post(visitorId);
  assert.ok("post" in result && result.post);
  return result.post.id;
}
const listed = async (id: string, visitorId: string | null = null) =>
  (await listComments(visitorId, { sort: "new", page: 0 })).comments.find((item) => item.id === id);

test("a visitor gets one comment, even when two arrive together, and can reply more than once", async () => {
  const visitor = randomUUID();
  const statuses = (await Promise.all([post(visitor), post(visitor)])).map(({ status }) => status).sort();
  assert.deepEqual(statuses, [201, 409]);
  const other = await comment();
  assert.equal((await post(visitor, other)).status, 201);
  assert.equal((await post(visitor, other)).status, 201);
  assert.equal((await listed(other))?.replies.length, 2);
});

test("replies stop at the hourly limit and can't be nested", async () => {
  const visitor = randomUUID(), parent = await comment();
  const first = await post(visitor, parent);
  assert.ok("post" in first && first.post);
  assert.equal((await post(visitor, first.post.id)).status, 404);
  for (let sent = 1; sent < 12; sent++) assert.equal((await post(visitor, parent)).status, 201);
  assert.equal((await post(visitor, parent)).status, 429);
});

test("a like counts once for each visitor and can be taken back", async () => {
  const id = await comment(), visitor = randomUUID();
  await setLike(id, visitor, true);
  assert.equal(await setLike(id, visitor, true), 1);
  assert.equal(await setLike(id, randomUUID(), true), 2);
  assert.equal((await listed(id, visitor))?.liked, true);
  assert.equal(await setLike(id, visitor, false), 1);
});

test("only the writer can delete, replies survive, and the writer can comment again", async () => {
  const writer = randomUUID(), replier = randomUUID(), id = await comment(writer);
  const reply = await post(replier, id);
  assert.ok("post" in reply && reply.post);
  assert.equal(await deletePost(id, replier), false);
  assert.equal(await deletePost(id, writer), true);
  const left = await listed(id);
  assert.equal(left?.removed, true);
  assert.equal(left?.body, "");
  assert.equal(left?.replies.length, 1);
  assert.equal((await post(writer)).status, 201);
  // The empty space goes with its last reply.
  assert.equal(await deletePost(reply.post.id, replier), true);
  assert.equal(await listed(id), undefined);
});

test("three different reports hide a post, unless it was approved", async () => {
  const writer = randomUUID(), id = await comment(writer), kept = await comment(), same = randomUUID();
  await prisma.communityPost.update({ where: { id: kept }, data: { approvedAt: new Date() } });
  for (const visitor of [same, same, randomUUID()]) await reportPost(id, visitor);
  assert.ok(await listed(id));
  await reportPost(id, randomUUID());
  for (let count = 0; count < 4; count++) await reportPost(kept, randomUUID());
  assert.equal(await listed(id), undefined);
  assert.ok(await listed(kept));
  // Hidden posts can't be deleted to make room for another.
  assert.equal(await deletePost(id, writer), false);
  assert.equal((await post(writer)).status, 409);
});

test("links, phone and account numbers, and our own name are turned away", () => {
  const accepts = (fields: object) => communityPostSchema.safeParse({ name: "Ada", body: "Clients pay late", ...fields }).success;
  assert.ok(accepts({}));
  assert.ok(accepts({ body: "They owe me ₦1,200,000 since 2025. No receipt, no reply..." }));
  for (const body of ["See https://x.y", "go to cheap.ng now", "mail me@site.com", "Pay 0123456789", "call 0803 123 4567", "ok"]) assert.equal(accepts({ body }), false, body);
  for (const name of ["Majemu", "The Majemu team", "M a j e m u", " "]) assert.equal(accepts({ name }), false, name);
});
