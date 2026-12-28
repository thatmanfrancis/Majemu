import "server-only";
import { createHmac, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { compare } from "bcryptjs";
import { sendEmail } from "@/lib/email";
import { prisma } from "@/lib/prisma";
import { joinInvitedTeams } from "@/lib/team";

const codeLifetimeMs = 10 * 60_000;
const resendCooldownMs = 60_000;
const maxAttempts = 5;

function digestCode(id: string, code: string) {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is required for email verification");

  // A keyed digest protects six-digit codes from offline guessing if the database is exposed.
  return createHmac("sha256", secret).update(`majemu-email-verification:${id}:${code}`).digest("hex");
}

export async function sendVerificationCode(email: string) {
  const code = String(randomInt(1_000_000)).padStart(6, "0");
  const id = randomUUID();

  try {
    const tokenHash = digestCode(id, code);
    const issued = await prisma.$transaction(async (tx) => {
      // Issuance and verification lock the same account, so only the newest code can be used.
      await tx.$queryRaw`SELECT id FROM "User" WHERE email = ${email} FOR UPDATE`;
      const user = await tx.user.findUnique({ where: { email } });
      if (!user?.passwordHash || user.emailVerified) return false;

      const now = new Date();
      const unused = { userId: user.id, consumedAt: null };
      const recent = await tx.emailVerificationToken.findFirst({
        where: { ...unused, createdAt: { gte: new Date(now.getTime() - resendCooldownMs) } },
      });
      if (recent) return false;

      await tx.emailVerificationToken.deleteMany({ where: unused });
      await tx.emailVerificationToken.create({
        data: { id, userId: user.id, email, tokenHash, createdAt: now, expiresAt: new Date(now.getTime() + codeLifetimeMs) },
      });
      return true;
    });

    if (issued) {
      await sendEmail(email, "Verify your Majemu email", `Your Majemu verification code is ${code}. It expires in 10 minutes.`);
    }
  } catch (error) {
    console.error("Verification email could not be sent", error instanceof Error ? error.name : "UnknownError");
  }
}

export async function verifyEmailCode(email: string, code: string, password: string) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE email = ${email} FOR UPDATE`;
    const user = await tx.user.findUnique({ where: { email } });
    if (!user?.passwordHash || user.emailVerified) return false;

    const now = new Date();
    const verification = await tx.emailVerificationToken.findFirst({
      where: { userId: user.id, email, consumedAt: null, expiresAt: { gt: now } },
      orderBy: { createdAt: "desc" },
    });
    if (!verification || verification.failedAttempts >= maxAttempts) return false;

    const expected = Buffer.from(verification.tokenHash, "hex");
    const submitted = Buffer.from(digestCode(verification.id, code), "hex");
    const codeMatches = timingSafeEqual(expected, submitted);

    // The password proves the person verifying controls the signup as well as the inbox.
    if (!codeMatches || !(await compare(password, user.passwordHash))) {
      await tx.emailVerificationToken.update({
        where: { id: verification.id },
        data: { failedAttempts: { increment: 1 } },
      });
      return false;
    }

    const verifiedAt = new Date();
    if (verifiedAt >= verification.expiresAt) return false;

    await tx.emailVerificationToken.update({ where: { id: verification.id }, data: { consumedAt: verifiedAt } });
    await tx.user.update({ where: { id: user.id }, data: { emailVerified: verifiedAt } });
    await joinInvitedTeams(tx, user.id, email);
    return true;
  });
}
