import "server-only";
import { runsMajemu } from "@/lib/admin/access";
import { prisma } from "@/lib/prisma";

/** Adds one of our own ideas, straight onto the page. */
export const addIdea = (title: string) => prisma.communityIdea.create({ data: { title, publishedAt: new Date() }, select: { id: true } });

/** Rewords an idea, puts it on the page, or takes it off. Returns whether it was still there. */
export async function changeIdea(id: string, { title, published }: { title?: string; published?: boolean }) {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.communityIdea.updateMany({ where: { id }, data: { title, ...(published === false && { publishedAt: null }) } });
    // An idea that is already there keeps its day, which decides its place among equal piles.
    if (published) await tx.communityIdea.updateMany({ where: { id, publishedAt: null }, data: { publishedAt: new Date() } });
    return count > 0;
  });
}

/** Deletes an idea for good. One that is on the page has to come off it first, so a pile can't go in one tap. */
export async function deleteIdea(id: string) {
  const { count } = await prisma.communityIdea.deleteMany({ where: { id, publishedAt: null } });
  return count > 0;
}

export async function removeFromWaitlist(id: string) {
  const { count } = await prisma.waitlistEntry.deleteMany({ where: { id } });
  return count > 0;
}

const gone = { status: 409, message: "This email isn’t waiting for you any more. Load the page again." } as const;

/** Puts a failed email back in the queue with fresh attempts, unless what it was about is gone. */
export async function sendAgain(id: string, now = new Date()) {
  return prisma.$transaction(async (tx) => {
    const email = await tx.notification.findFirst({
      where: { id, channel: "EMAIL", status: "FAILED" },
      select: { event: true, reminderId: true, deduplicationKey: true, invoice: { select: { status: true } } },
    });
    if (!email) return gone;
    if (email.invoice?.status === "VOID") return { status: 409, message: "That invoice was cancelled, so its link no longer works. Dismiss this email instead." } as const;
    if (email.event === "team_invite") {
      const invite = await tx.teamInvite.findUnique({ where: { id: email.deduplicationKey?.replace("team_invite:", "") ?? "" }, select: { id: true } });
      if (!invite) return { status: 409, message: "That invite was used or taken back. Dismiss this email instead." } as const;
    }
    const { count } = await tx.notification.updateMany({ where: { id, status: "FAILED" }, data: { status: "PENDING", attemptCount: 0, nextAttemptAt: now, lastError: null } });
    if (!count) return gone;
    // The sender skips a reminder that isn't waiting, and checks again that there is still something to pay.
    if (email.reminderId) await tx.reminder.updateMany({ where: { id: email.reminderId, status: "FAILED" }, data: { status: "PENDING" } });
    return { status: 200, message: "Back in the queue." } as const;
  });
}

/** Takes a failed email off the list without sending it. */
export async function dismissEmail(id: string) {
  const { count } = await prisma.notification.updateMany({ where: { id, channel: "EMAIL", status: "FAILED" }, data: { status: "CANCELED" } });
  return count ? ({ status: 200, message: "Dismissed." } as const) : gone;
}

/** Locks an account and every business it owns. lib/delete-account.ts deletes what is private 30 days later. */
export async function closeAccount(id: string, now = new Date()) {
  return prisma.$transaction(async (tx) => {
    // Signing in takes the same lock, so no session can start while this one ends them all.
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${id} FOR UPDATE`;
    const user = await tx.user.findUnique({ where: { id }, select: { email: true, emailVerified: true, closedAt: true } });
    if (!user) return { status: 404, message: "That account is gone." } as const;
    if (user.closedAt) return { status: 409, message: "This account is already closed." } as const;
    if (runsMajemu(user)) return { status: 409, message: "This account runs Majemu. Take it off ADMIN_EMAILS first." } as const;
    await tx.user.update({ where: { id }, data: { closedAt: now } });
    await tx.session.deleteMany({ where: { userId: id } });
    return { status: 200, message: "Account closed." } as const;
  });
}

/** Opens a closed account again, until its private records are deleted. */
export async function reopenAccount(id: string) {
  const { count } = await prisma.user.updateMany({ where: { id, closedAt: { not: null }, deletedAt: null }, data: { closedAt: null } });
  return count ? ({ status: 200, message: "Account open again." } as const) : ({ status: 409, message: "This account is open already, or was deleted." } as const);
}
