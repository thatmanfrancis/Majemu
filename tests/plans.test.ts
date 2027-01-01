import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";

// These tests write records, so they only run against a database named explicitly for testing.
const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl) throw new Error("Set TEST_DATABASE_URL to a disposable, migrated PostgreSQL database.");
process.env.DATABASE_URL = databaseUrl;

const { prisma } = await import("@/lib/prisma");
const { readPlans, savePlan } = await import("@/lib/plan-details");
const { startingPlans } = await import("@/lib/plans");
const { countSubscribers, listSubscribers } = await import("@/lib/admin/data");
const { planSchema } = await import("@/validations/admin");

const clear = async () => {
  await prisma.planDetails.deleteMany();
  await prisma.subscription.deleteMany();
};
before(clear);
after(async () => {
  await clear();
  await prisma.$disconnect();
});

test("a plan keeps its starting words until an admin changes it, and its price can be taken back", async () => {
  assert.deepEqual(await readPlans(), startingPlans);
  const change = { name: "Steady", summary: "For clients who come back.", price: 7500, features: ["Monthly invoices"] };
  await savePlan("regular", change);
  const [solo, regular, team] = await readPlans();
  assert.deepEqual([solo, team], [startingPlans[0], startingPlans[2]]);
  assert.deepEqual(regular, { key: "regular", ...change });
  assert.equal((await prisma.planDetails.findUniqueOrThrow({ where: { key: "regular" } })).monthlyPrice, 750_000n);
  await savePlan("regular", { ...change, price: null });
  assert.equal((await readPlans())[1].price, null);
});

test("a price is whole naira or nothing", () => {
  const plan = { name: "Solo", summary: "For one.", price: 5000, features: ["A"] };
  assert.equal(planSchema.parse(plan).price, 5000);
  assert.equal(planSchema.parse({ ...plan, price: null }).price, null);
  for (const wrong of [{ price: 0 }, { price: -5 }, { price: 99.5 }, { price: "5000" }, { price: undefined }, { features: [] }, { features: [" "] }, { name: " " }, { extra: 1 }]) assert.equal(planSchema.safeParse({ ...plan, ...wrong }).success, false, JSON.stringify(wrong));
});

test("subscribers are counted by plan, without closed accounts", async () => {
  const make = async (plan: string, status: "ACTIVE" | "PAST_DUE" | "CANCELED", closedAt?: Date) => {
    const owner = await prisma.user.create({ data: { email: `${randomUUID()}@example.com`, closedAt } });
    const { id: businessId } = await prisma.business.create({ data: { ownerId: owner.id, name: `Shop ${plan}` } });
    await prisma.subscription.create({ data: { businessId, plan, status } });
  };
  await make("solo", "ACTIVE");
  await make("team", "ACTIVE");
  await make("team", "PAST_DUE");
  await make("solo", "ACTIVE", new Date());
  assert.deepEqual(await countSubscribers(), { solo: 1, team: 1 });
  const { rows, active, late, ended } = await listSubscribers({ status: "ACTIVE", search: "shop team", page: 1 });
  assert.deepEqual([rows.length, rows[0].plan, active, late, ended], [1, "team", 1, 1, 0]);
});
