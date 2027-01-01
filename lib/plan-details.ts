import "server-only";
import { cache } from "react";
import { startingPlans, type Plan, type PlanKey } from "@/lib/plans";
import { prisma } from "@/lib/prisma";
import type { PlanChange } from "@/validations/admin";

/** The plans as an admin left them, smallest first. */
export async function readPlans(): Promise<Plan[]> {
  const saved = await prisma.planDetails.findMany();
  return startingPlans.map((plan) => {
    const change = saved.find(({ key }) => key === plan.key);
    return change ? { key: plan.key, name: change.name, summary: change.summary, features: change.features, price: change.monthlyPrice === null ? null : Number(change.monthlyPrice / 100n) } : plan;
  });
}

/** The same for the public pages. They are built ahead, maybe where there is no database, so they fall back to plans without prices. */
export const getPlans = cache(async () => {
  try {
    return await readPlans();
  } catch (error) {
    console.error("The plans could not be read", error instanceof Error ? error.name : "UnknownError");
    return startingPlans;
  }
});

export async function savePlan(key: PlanKey, { price, ...words }: PlanChange) {
  const data = { ...words, monthlyPrice: price === null ? null : BigInt(price) * 100n };
  await prisma.planDetails.upsert({ where: { key }, create: { key, ...data }, update: data });
}
