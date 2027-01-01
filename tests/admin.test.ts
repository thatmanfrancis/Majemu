import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";

// These tests write records, so they only run against a database named explicitly for testing.
const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl) throw new Error("Set TEST_DATABASE_URL to a disposable, migrated PostgreSQL database.");
process.env.DATABASE_URL = databaseUrl;

const { prisma } = await import("@/lib/prisma");
const { runsMajemu } = await import("@/lib/admin/access");
const { addIdea, changeIdea, deleteIdea, dismissEmail, removeFromWaitlist, sendAgain } = await import("@/lib/admin/changes");
const { exportWaitlist, getBusiness, getWaitlistEntry, listBusinesses, listEmails, listIdeas, readWaitlist, searchEverything } = await import("@/lib/admin/data");
const { changeIdeaSchema } = await import("@/validations/admin");

const ideas: string[] = [], entries: string[] = [];
after(async () => {
  await prisma.communityIdea.deleteMany({ where: { id: { in: ideas } } });
  await prisma.waitlistEntry.deleteMany({ where: { id: { in: entries } } });
  await prisma.$disconnect();
});

const address = () => `${randomUUID()}@example.com`;
async function business(name = "Ada Studio") {
  const owner = await prisma.user.create({ data: { name: "Ada", email: address(), emailVerified: new Date(), passwordHash: "secret-hash" } });
  return prisma.business.create({ data: { ownerId: owner.id, name } });
}
async function invoice(businessId: string, status: "SENT" | "VOID" = "SENT") {
  const client = await prisma.client.create({ data: { businessId, name: "Private Client" } });
  return prisma.invoice.create({
    data: { businessId, clientId: client.id, number: randomUUID(), status, issueDate: new Date(), sentAt: new Date(), subtotal: 500n, total: 500n, balance: 500n },
  });
}
const failed = (businessId: string, more: object = {}) =>
  prisma.notification.create({ data: { businessId, channel: "EMAIL", recipient: address(), event: "invoice_sent", payload: {}, status: "FAILED", attemptCount: 5, lastError: "Error", ...more } });
// Other tests send everything that is due, so what goes back in the queue here is due much later.
const later = new Date("2100-01-01");
const read = (id: string) => prisma.notification.findUniqueOrThrow({ where: { id } });

test("only a confirmed address on the list runs Majemu", () => {
  const before = process.env.ADMIN_EMAILS;
  const person = (email: string | null, emailVerified: Date | null = new Date()) => ({ email, emailVerified });
  process.env.ADMIN_EMAILS = " Ada@Majemu.com, tolu@majemu.com ,";
  assert.equal(runsMajemu(person("ada@majemu.com")), true);
  assert.equal(runsMajemu(person("TOLU@majemu.com")), true);
  assert.equal(runsMajemu(person("ada@majemu.com", null)), false);
  assert.equal(runsMajemu(person("a@majemu.com")), false);
  assert.equal(runsMajemu(person("")), false);
  assert.equal(runsMajemu(person(null)), false);
  assert.equal(runsMajemu(null), false);
  for (const empty of ["", " , ", undefined]) {
    if (empty === undefined) delete process.env.ADMIN_EMAILS;
    else process.env.ADMIN_EMAILS = empty;
    assert.equal(runsMajemu(person("ada@majemu.com")), false);
    assert.equal(runsMajemu(person("")), false);
  }
  if (before === undefined) delete process.env.ADMIN_EMAILS;
  else process.env.ADMIN_EMAILS = before;
});

test("an idea is reworded, published, kept in place, taken off, and only then deleted", async () => {
  const { id } = await prisma.communityIdea.create({ data: { title: "dollars pls" } });
  ideas.push(id);
  const idea = () => prisma.communityIdea.findUnique({ where: { id } });
  assert.equal(await changeIdea(id, { title: "Send invoices in dollars", published: true }), true);
  const first = await idea();
  assert.equal(first?.title, "Send invoices in dollars");
  assert.ok(first?.publishedAt);
  await changeIdea(id, { published: true });
  await changeIdea(id, { title: "Invoices in dollars" });
  assert.deepEqual((await idea())?.publishedAt, first.publishedAt);
  assert.equal(await deleteIdea(id), false);
  await changeIdea(id, { published: false });
  assert.equal((await idea())?.publishedAt, null);
  assert.equal(await deleteIdea(id), true);
  assert.equal(await idea(), null);
  assert.equal(await changeIdea(id, { published: true }), false);
  const ours = await addIdea("Our own idea");
  ideas.push(ours.id);
  assert.ok((await prisma.communityIdea.findUniqueOrThrow({ where: { id: ours.id } })).publishedAt);
  assert.equal(changeIdeaSchema.safeParse({}).success, false);
  assert.equal(changeIdeaSchema.safeParse({ title: "See www.spam.com" }).success, false);
});

test("the waitlist is searched, paged, exported safely, and someone can be removed", async () => {
  const country = `Land ${randomUUID()}`;
  await prisma.waitlistEntry.createMany({
    data: Array.from({ length: 52 }, (_, index) => ({ name: index ? `Person ${index}` : '=HYPERLINK("x")', email: address(), country, role: index % 2 ? "AGENCY" : "FREELANCER", useCase: "Invoices, mostly", createdAt: new Date(Date.UTC(2026, 0, 1, 0, index)) }) as const),
  });
  entries.push(...(await prisma.waitlistEntry.findMany({ where: { country }, select: { id: true } })).map(({ id }) => id));
  const read = (more: object = {}) => readWaitlist({ search: country.toUpperCase(), by: "role", pick: "", page: 1, ...more });
  const first = await read();
  assert.deepEqual([first.rows.length, first.total, first.pages, first.rows[0].name], [20, 52, 3, "Person 51"]);
  const sizes = Object.fromEntries(first.groups.role.map(({ key, size }) => [key, size]));
  assert.deepEqual([sizes.AGENCY, sizes.FREELANCER, sizes.OTHER], [26, 26, 0]);
  assert.deepEqual([(await read({ page: 99 })).page, (await read({ page: -3 })).page], [3, 1]);
  assert.deepEqual([(await read({ pick: "AGENCY" })).total, (await read({ pick: "nonsense" })).total, (await read({ pick: "nonsense" })).pick], [26, 52, ""]);
  const file = await exportWaitlist();
  assert.ok(file.includes(`"'=HYPERLINK(""x"")"`));
  assert.ok(file.includes('"Invoices, mostly"'));
  assert.equal(await removeFromWaitlist(entries[0]), true);
  assert.equal(await removeFromWaitlist(entries[0]), false);
});

test("a business shows how much it uses Majemu, and nothing private", async () => {
  const name = `Studio ${randomUUID()}`;
  const { id } = await business(name);
  await invoice(id);
  const list = await listBusinesses({ search: name, page: 1 });
  assert.deepEqual([list.total, list.rows[0].shared], [1, 1]);
  const seen = await getBusiness(id);
  assert.deepEqual([seen?.counts.invoices, seen?.counts.clients, seen?.bank, seen?.owner.signsInWith], [1, 1, "none", ["Password"]]);
  const sent = JSON.stringify([list, seen], (_, value) => (typeof value === "bigint" ? String(value) : value));
  for (const secret of ["Private Client", "secret-hash", "passwordHash", "total\":\"500"]) assert.ok(!sent.includes(secret), secret);
  assert.equal(await getBusiness("missing"), null);
});

test("a failed email goes back in the queue once, with its reminder", async () => {
  const { id: businessId } = await business();
  const { id: invoiceId } = await invoice(businessId);
  const reminder = await prisma.reminder.create({ data: { invoiceId, channel: "EMAIL", scheduledAt: new Date(), status: "FAILED" } });
  const { id } = await failed(businessId, { invoiceId, reminderId: reminder.id, event: "payment_reminder" });
  const answers = (await Promise.all([sendAgain(id, later), sendAgain(id, later)])).map(({ status }) => status).sort();
  assert.deepEqual(answers, [200, 409]);
  const { status, attemptCount, lastError } = await read(id);
  assert.deepEqual({ status, attemptCount, lastError }, { status: "PENDING", attemptCount: 0, lastError: null });
  assert.equal((await prisma.reminder.findUniqueOrThrow({ where: { id: reminder.id } })).status, "PENDING");
  assert.equal((await dismissEmail(id)).status, 409);
});

test("an email about something that is gone isn't sent, and can be dismissed", async () => {
  const { id: businessId } = await business();
  const cancelled = await failed(businessId, { invoiceId: (await invoice(businessId, "VOID")).id });
  const invited = await failed(businessId, { event: "team_invite", deduplicationKey: `team_invite:${randomUUID()}` });
  for (const { id } of [cancelled, invited]) {
    assert.equal((await sendAgain(id, later)).status, 409);
    assert.equal((await read(id)).status, "FAILED");
    assert.equal((await dismissEmail(id)).status, 200);
    assert.equal((await read(id)).status, "CANCELED");
  }
  const invite = await prisma.teamInvite.create({ data: { businessId, email: address(), role: "STAFF" } });
  const open = await failed(businessId, { event: "team_invite", deduplicationKey: `team_invite:${invite.id}` });
  assert.equal((await sendAgain(open.id, later)).status, 200);
});

test("the crowd groups everyone by country and by when they joined, and marks who a search finds", async () => {
  const mark = randomUUID();
  const now = new Date();
  const ago = (days: number) => new Date(now.getTime() - days * 86_400_000);
  // More in each than any other test in this file adds to one country.
  const lands = [90, 80, 70, 60, 3, 2].map((people, index) => ({ country: `${index} ${mark}`, people }));
  const joined = [0, 6.9, 7.1, 20, 31];
  await prisma.waitlistEntry.createMany({
    data: lands.flatMap(({ country, people }) => Array.from({ length: people }, (_, index) => ({ name: `Crowd ${index}`, email: address(), country, role: "BUSINESS" as const, useCase: "Invoices", createdAt: ago(joined[index % 5]) }))),
  });
  const mine = (await prisma.waitlistEntry.findMany({ where: { country: { contains: mark } }, select: { id: true } })).map(({ id }) => id);
  entries.push(...mine);
  const read = (more: object) => readWaitlist({ search: mark, by: "joined", pick: "", page: 1, now, ...more });

  const list = await read({});
  assert.deepEqual(list.groups.joined.map(({ size }) => size), [124, 61, 60, 60]);
  assert.deepEqual((await Promise.all(["week", "before", "month", "earlier"].map((pick) => read({ pick })))).map(({ total }) => total), [124, 61, 60, 60]);
  const { country: countries } = list.groups;
  assert.equal(countries.length, 5);
  assert.deepEqual(countries.slice(0, 4).map(({ name, people }) => [name, people]), lands.slice(0, 4).map(({ country, people }) => [country, people]));
  assert.deepEqual([countries[4].key, countries[4].size], ["elsewhere", 5]);
  assert.equal((await read({ by: "country", pick: "elsewhere" })).total, 5);

  assert.ok(list.dots.length <= 400);
  assert.equal(new Set(list.dots.map(({ id }) => id)).size, list.dots.length);
  assert.equal(list.matches?.length, list.dots.filter(({ id }) => mine.includes(id)).length);
  assert.equal((await read({ search: "" })).matches, null);

  const [one] = list.rows;
  assert.equal((await getWaitlistEntry(one.id))?.place, 1 + (await prisma.waitlistEntry.count({ where: { OR: [{ createdAt: { lt: one.createdAt } }, { createdAt: one.createdAt, id: { lt: one.id } }] } })));
  assert.equal(await getWaitlistEntry("gone"), null);
});

test("one search finds people, businesses, accounts, ideas and emails, and nothing inside a business", async () => {
  const mark = randomUUID();
  const entry = await prisma.waitlistEntry.create({ data: { name: `Waiting ${mark}`, email: address(), country: "Ghana", role: "OTHER", useCase: "x" } });
  entries.push(entry.id);
  const idea = await prisma.communityIdea.create({ data: { title: `Idea ${mark}` } });
  ideas.push(idea.id);
  const { id: businessId } = await business(`Shop ${mark}`);
  await failed(businessId);
  const person = await prisma.user.create({ data: { name: `New ${mark}`, email: address() } });
  await prisma.client.create({ data: { businessId, name: `Secret ${mark}` } });

  const found = await searchEverything(mark.toUpperCase());
  assert.deepEqual(found.map(({ name, hits }) => [name, hits.length]), [["Waitlist", 1], ["Businesses", 1], ["Accounts", 1], ["Ideas", 1], ["Emails", 1]]);
  assert.ok(!JSON.stringify(found).includes("Secret"));
  assert.equal(found[0].hits[0].href, `/admin/waitlist?person=${entry.id}`);
  assert.ok(found[2].hits[0].href.includes(encodeURIComponent(person.email!)));
  assert.deepEqual(await searchEverything(randomUUID()), []);

  assert.equal((await listIdeas({ shown: false, search: mark, page: 1 })).total, 1);
  assert.equal((await listEmails({ waiting: false, search: mark, page: 1 })).failed, 1);
});
