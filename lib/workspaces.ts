import "server-only";
import type { Prisma } from "@prisma/client";
import { auth } from "@/auth";
import { accountClosed, openOwner } from "@/lib/close-account";
import { prisma } from "@/lib/prisma";

export const workspaceProfile = {
  id: true,
  name: true,
  address: true,
  logoUrl: true,
  taxId: true,
  currency: true,
  defaultVatPct: true,
  workspaceType: true,
  onboardingCompletedAt: true,
} satisfies Prisma.BusinessSelect;

export async function requireVerifiedUser() {
  const session = await auth();
  if (!session?.user.id) {
    return { ok: false, response: Response.json({ message: "Sign in first." }, { status: 401 }) } as const;
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, email: true, emailVerified: true, closedAt: true },
  });
  if (user?.closedAt) {
    return { ok: false, response: Response.json({ message: await accountClosed() }, { status: 403 }) } as const;
  }
  if (!user?.email || !user.emailVerified) {
    return { ok: false, response: Response.json({ message: "Verify your email first." }, { status: 403 }) } as const;
  }

  return { ok: true, userId: user.id } as const;
}

export function workspaceAccess(userId: string, permission: "read" | "manage" | "owner"): Prisma.BusinessWhereInput {
  if (permission === "owner") return { ownerId: userId, ...openOwner };

  const membership = permission === "manage" ? { userId, role: "ADMIN" as const } : { userId };
  return {
    ...openOwner,
    OR: [{ ownerId: userId }, { members: { some: membership } }],
  };
}

export function workspaceNotFound() {
  // Return the same response for missing and inaccessible workspaces.
  return Response.json({ message: "Workspace not found." }, { status: 404 });
}
