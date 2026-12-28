import type { Metadata } from "next";
import { Team } from "@/components/dash/team";
import { openBusiness } from "@/lib/dash/session";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Team" };

export default async function TeamPage() {
  const { business, base } = await openBusiness("manage");
  const person = { select: { id: true, name: true, email: true } } as const;
  const { owner, members, invites } = await prisma.business.findUniqueOrThrow({
    where: { id: business.id },
    select: { owner: person, members: { orderBy: { userId: "asc" }, select: { role: true, canRecordExpenses: true, user: person } }, invites: { orderBy: { createdAt: "asc" }, select: { id: true, email: true, role: true, canRecordExpenses: true } } },
  });
  return <Team endpoint={`${base}/members`} owner={owner} members={members} invites={invites} canChange={business.role === "OWNER"} />;
}
