import "server-only";
import type { MemberRole, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

const day = 24 * 60 * 60_000;
/** Enough to set up a team, and too few to be any use to a spammer. */
const invitesADay = 20;

/** Adds someone to a team or changes their role. A person without a confirmed account is invited by email and joins once they have one. */
export async function addToTeam(
  businessId: string,
  ownerId: string,
  { email, role, canRecordExpenses }: { email: string; role: MemberRole; canRecordExpenses?: boolean },
) {
  return prisma.$transaction(async (tx) => {
    // The owner is stored on the workspace and cannot be assigned or replaced via membership.
    const [business] = await tx.$queryRaw<{ name: string }[]>`
      SELECT name FROM "Business" WHERE id = ${businessId} AND "ownerId" = ${ownerId} FOR UPDATE
    `;
    if (!business) return { status: 404, message: "Workspace not found." } as const;

    const user = await tx.user.findUnique({ where: { email }, select: { id: true, emailVerified: true } });
    if (user?.id === ownerId) return { status: 409, message: "You own this business, so you can already do everything." } as const;
    const expenses = role === "STAFF" ? canRecordExpenses : undefined;
    if (user?.emailVerified) {
      const member = await tx.businessMember.upsert({
        where: { businessId_userId: { businessId, userId: user.id } },
        create: { businessId, userId: user.id, role, canRecordExpenses: expenses },
        update: { role, canRecordExpenses: expenses },
        select: { userId: true, role: true },
      });
      return { status: 200, member } as const;
    }

    const key = { businessId_email: { businessId, email } };
    if (await tx.teamInvite.findUnique({ where: key, select: { id: true } })) {
      await tx.teamInvite.update({ where: key, data: { role, canRecordExpenses: Boolean(expenses) } });
      return { status: 200, invited: true } as const;
    }
    const askedAt = new Date();
    const asked = { businessId, event: "team_invite", payload: { path: ["askedAt"], gt: new Date(askedAt.getTime() - day).toISOString() } };
    if ((await tx.notification.count({ where: asked })) >= invitesADay) {
      return { status: 429, message: "That’s a lot of invites for one day. Try again tomorrow." } as const;
    }
    const owner = await tx.user.findUnique({ where: { id: ownerId }, select: { name: true, email: true } });
    const invite = await tx.teamInvite.create({ data: { businessId, email, role, canRecordExpenses: expenses }, select: { id: true } });
    await tx.notification.create({ data: {
      businessId, channel: "EMAIL", recipient: email, event: "team_invite", nextAttemptAt: askedAt, deduplicationKey: `team_invite:${invite.id}`,
      payload: {
        askedAt: askedAt.toISOString(),
        subject: `Join ${business.name} on Majemu`,
        lines: [
          `${owner?.name || owner?.email || "The owner"} asked you to join ${business.name} on Majemu, where the business sends its invoices.`,
          `Create an account with this email address, ${email}, and ${business.name} opens for you.`,
          "If you don’t know them, ignore this email.",
        ],
      },
    } });
    return { status: 202, invited: true } as const;
  });
}

/** Takes back an invite, and its email if that hasn't gone yet. */
export async function cancelInvite(businessId: string, ownerId: string, id: string) {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.teamInvite.deleteMany({ where: { id, businessId, business: { ownerId } } });
    if (count) await tx.notification.updateMany({ where: { deduplicationKey: `team_invite:${id}`, status: "PENDING" }, data: { status: "CANCELED" } });
    return count > 0;
  });
}

/** Turns the invites for an email address into memberships. Only call it once the person has proved that the address is theirs. */
export async function joinInvitedTeams(db: Prisma.TransactionClient, userId: string, email: string) {
  // One statement, so an invite is either cancelled or used, and never both.
  return db.$executeRaw`
    WITH used AS (DELETE FROM "TeamInvite" WHERE email = ${email.toLowerCase()} RETURNING id, "businessId", role, "canRecordExpenses")
    INSERT INTO "BusinessMember" (id, "businessId", "userId", role, "canRecordExpenses")
    SELECT used.id, "businessId", ${userId}, role, "canRecordExpenses" FROM used
    JOIN "Business" ON "Business".id = "businessId" AND "ownerId" <> ${userId}
    ON CONFLICT ("businessId", "userId") DO NOTHING
  `;
}
