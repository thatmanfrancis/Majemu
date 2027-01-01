import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { hash } from "bcryptjs";
import { sendEmail } from "@/lib/email";
import { prisma } from "@/lib/prisma";

/** "Google", "Apple" or "Apple or Google". */
export const signInNames = (accounts: { provider: string }[]) =>
  [...new Set(accounts.map(({ provider }) => provider[0].toUpperCase() + provider.slice(1)))].sort().join(" or ");

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function sendPasswordResetEmail(email: string) {
  try {
    const { AUTH_URL } = process.env;
    if (!AUTH_URL) throw new Error("AUTH_URL is required for password reset links");

    const token = randomBytes(32).toString("hex");
    const tokenHash = hashToken(token);
    const issued = await prisma.$transaction(async (tx) => {
      // Serialize issuance so concurrent requests cannot bypass the per-account cooldown.
      await tx.$queryRaw`SELECT id FROM "User" WHERE email = ${email} FOR UPDATE`;
      const user = await tx.user.findUnique({ where: { email }, include: { accounts: { select: { provider: true } } } });
      if (!user || (!user.passwordHash && !user.accounts.length)) return false;

      const now = new Date();
      const recent = await tx.passwordResetToken.findFirst({
        where: { userId: user.id, createdAt: { gte: new Date(now.getTime() - 60_000) } },
      });
      if (recent) return false;

      await tx.passwordResetToken.create({
        data: { userId: user.id, email, tokenHash, createdAt: now, expiresAt: new Date(now.getTime() + 30 * 60_000) },
      });
      // Without a password the token can't be used, and only holds back another email for a minute.
      return user.passwordHash ? "link" : signInNames(user.accounts);
    });

    if (!issued) return;
    if (issued !== "link") {
      const enter = new URL("/desk/enter", AUTH_URL);
      await sendEmail(email, "How you sign in to Majemu", `You sign in to Majemu with ${issued}, so there’s no password to reset.\n\nSign in here: ${enter}\n\nIf you didn’t ask for this, ignore this email.`);
      return;
    }
    const url = new URL("/desk/renew", AUTH_URL);
    // The client reads the fragment and sends the secret in the POST body.
    url.hash = new URLSearchParams({ token }).toString();
    await sendEmail(email, "Reset your Majemu password", `Reset your password: ${url.toString()}\n\nThis link expires in 30 minutes.`);
  } catch (error) {
    console.error("Password reset email could not be sent", error instanceof Error ? error.name : "UnknownError");
  }
}

export async function resetPassword(token: string, password: string) {
  const tokenHash = hashToken(token);
  const existing = await prisma.passwordResetToken.findUnique({ where: { tokenHash } });
  if (!existing || existing.consumedAt || existing.expiresAt <= new Date()) return false;

  // Hash before taking the database lock. Recheck the token after acquiring it.
  const passwordHash = await hash(password, 12);
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${existing.userId} FOR UPDATE`;
    const user = await tx.user.findUnique({ where: { id: existing.userId } });
    if (!user?.passwordHash || user.email !== existing.email) return false;

    const now = new Date();
    const claimed = await tx.passwordResetToken.updateMany({
      where: { id: existing.id, consumedAt: null, expiresAt: { gt: now } },
      data: { consumedAt: now },
    });
    if (!claimed.count) return false;

    // Commit the password change, token revocation and session invalidation together.
    await tx.user.update({ where: { id: user.id }, data: { passwordHash } });
    await tx.passwordResetToken.deleteMany({ where: { userId: user.id, consumedAt: null } });
    await tx.session.deleteMany({ where: { userId: user.id } });
    return true;
  });
}
