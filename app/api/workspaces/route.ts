import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireVerifiedUser, workspaceAccess, workspaceProfile } from "@/lib/workspaces";
import { workspaceProfileSchema } from "@/validations/workspaces";

export const runtime = "nodejs";

export async function GET() {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const workspaces = await prisma.business.findMany({
    where: workspaceAccess(actor.userId, "read"),
    select: {
      ...workspaceProfile,
      ownerId: true,
      members: { where: { userId: actor.userId }, select: { role: true } },
    },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });

  return Response.json({
    workspaces: workspaces.map(({ ownerId, members, ...profile }) => ({
      ...profile,
      role: ownerId === actor.userId ? "OWNER" : members[0]?.role,
    })),
  });
}

export async function POST(request: Request) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const body = await request.json().catch(() => undefined);
  if (body === undefined) return Response.json({ message: "Send a valid JSON body." }, { status: 400 });

  const result = workspaceProfileSchema.safeParse(body);
  if (!result.success) {
    return Response.json({ errors: z.flattenError(result.error) }, { status: 422 });
  }

  const workspace = await prisma.business.create({
    data: {
      ...result.data,
      ownerId: actor.userId,
      onboardingCompletedAt: new Date(),
    },
    select: workspaceProfile,
  });

  return Response.json({ workspace }, { status: 201 });
}
