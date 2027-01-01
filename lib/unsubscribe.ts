import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";

const sign = (id: string) => {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is required for unsubscribe links");
  return createHmac("sha256", secret).update(`unsubscribe:${id}`).digest("base64url");
};

/** Names one person's copy of a campaign, so that the address in the link never shows who they are. */
export const unsubscribeToken = (emailId: string) => `${emailId}.${sign(emailId)}`;

/** The copy that a link belongs to, or null if nobody made that link here. */
async function findCopy(token: string) {
  const [id, signature, ...rest] = token.split(".");
  if (!id || !signature || rest.length) return null;
  const expected = Buffer.from(sign(id));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return prisma.campaignEmail.findUnique({ where: { id }, select: { waitlistEntry: { select: { email: true } }, user: { select: { email: true } } } });
}

export const isUnsubscribeLink = async (token: string) => Boolean(await findCopy(token));

/** Stops every campaign to this person. Someone who left since then has nothing to stop. */
export async function unsubscribe(token: string) {
  const copy = await findCopy(token);
  if (!copy) return false;
  const email = (copy.user ?? copy.waitlistEntry)?.email?.toLowerCase();
  if (email) await prisma.emailOptOut.createMany({ data: { email }, skipDuplicates: true });
  return true;
}
