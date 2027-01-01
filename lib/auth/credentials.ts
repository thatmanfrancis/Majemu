import "server-only";
import { createHmac, randomBytes } from "node:crypto";
import { compare } from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { sessionMaxAge } from "@/lib/auth/session";

const windowMs = 15 * 60_000;
const maxAttempts = 10;
// A cost-12 dummy hash keeps missing accounts and social-only accounts on the bcrypt path.
const dummyHash = "$2b$12$3tD7SmIuG06HdDwNrKoVde1V52VweamcEvIp8KiCEFcyF/LwrvMB2";

export async function signInWithPassword(email: string, password: string, secret: string) {
  const key = createHmac("sha256", secret).update(`password-sign-in:${email}`).digest("hex");
  const now = Date.now();
  const windowStartsAt = new Date(Math.floor(now / windowMs) * windowMs);

  // PostgreSQL increments the counter atomically, including across separate app instances.
  const allowed = await prisma.$queryRaw<{ attempts: number }[]>`
    INSERT INTO "PasswordSignInAttempt" ("key", "windowStartsAt", "attempts")
    VALUES (${key}, ${windowStartsAt}, 1)
    ON CONFLICT ("key", "windowStartsAt") DO UPDATE
    SET "attempts" = "PasswordSignInAttempt"."attempts" + 1
    WHERE "PasswordSignInAttempt"."attempts" < ${maxAttempts}
    RETURNING "attempts"
  `;
  if (!allowed.length) {
    return { state: "rateLimited", retryAfter: Math.ceil((windowStartsAt.getTime() + windowMs - now) / 1000) } as const;
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, passwordHash: true, emailVerified: true, closedAt: true },
  });
  const valid = await compare(password, user?.passwordHash ?? dummyHash);
  if (!user?.passwordHash || !valid) return { state: "invalid" } as const;
  // Only someone with the right password learns that the account is closed.
  if (user.closedAt) return { state: "closed" } as const;
  if (!user.emailVerified) return { state: "unverified" } as const;

  return prisma.$transaction(async (tx) => {
    // Use the same user lock as password reset. A sign-in that checked the old hash
    // cannot recreate a session after the reset transaction revokes existing sessions.
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${user.id} FOR UPDATE`;
    const current = await tx.user.findUnique({
      where: { id: user.id },
      select: { email: true, emailVerified: true, passwordHash: true, closedAt: true },
    });
    if (!current || current.email !== email || current.passwordHash !== user.passwordHash) return { state: "invalid" } as const;
    if (current.closedAt) return { state: "closed" } as const;
    if (!current.emailVerified) return { state: "unverified" } as const;

    const session = await tx.session.create({
      data: {
        userId: user.id,
        sessionToken: randomBytes(32).toString("base64url"),
        expires: new Date(Date.now() + sessionMaxAge * 1000),
      },
      select: { sessionToken: true, expires: true },
    });
    return { state: "signedIn", session } as const;
  });
}
