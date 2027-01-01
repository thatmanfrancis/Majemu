import "server-only";
import type { Prisma } from "@prisma/client";
import { sendEmail } from "@/lib/email";
import { prisma } from "@/lib/prisma";

export const firstName = (name: string) => name.trim().split(/\s+/)[0];

/** Adds someone to the waitlist. The form tells them that we send news, which `newsOk` records. Joining again keeps the first entry, and so the first place in the queue. */
export async function joinWaitlist(data: Prisma.WaitlistEntryCreateManyInput) {
  return prisma.$transaction(async (tx) => {
    // Signups take turns, so two people who join at the same moment can't get the same number.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('waitlist'))`;
    const { count: added } = await tx.waitlistEntry.createMany({ data: { ...data, newsOk: true }, skipDuplicates: true });
    const { id, createdAt } = await tx.waitlistEntry.findUniqueOrThrow({
      where: { email: data.email },
      select: { id: true, createdAt: true },
    });
    const position = await tx.waitlistEntry.count({
      where: { OR: [{ createdAt: { lt: createdAt } }, { createdAt, id: { lte: id } }] },
    });
    return { id, position, already: added === 0 };
  });
}

/** Returns whether the email went out. A failed email must not undo a signup. */
export async function sendWaitlistEmail({ id, name, email, position }: { id: string; name: string; email: string; position: number }) {
  const text = `Hi ${firstName(name)},

You're number ${position.toLocaleString("en-NG")} on the Majemu waitlist.

If you've ever scrolled through a chat to work out who paid what, Majemu is for you. You send one invoice, your client pays in parts, and the balance keeps itself up to date.

We'll write to this address when we start rolling out. There's nothing you need to do until then.

The Majemu team

Didn't sign up? You can ignore this email.`;
  try {
    await sendEmail(email, `You're number ${position.toLocaleString("en-NG")} on the Majemu waitlist`, text, { idempotencyKey: `waitlist-${id}` });
    return true;
  } catch (error) {
    console.error("Waitlist email could not be sent", error instanceof Error ? error.message : "UnknownError");
    return false;
  }
}
