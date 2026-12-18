import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireVerifiedUser, workspaceAccess, workspaceNotFound } from "@/lib/workspaces";
import { setWorkspaceMemberSchema } from "@/validations/workspaces";

export const runtime = "nodejs";

type WorkspaceContext = { params: Promise<{ workspaceId: string }> };

export async function GET(_request: Request, { params }: WorkspaceContext) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const { workspaceId } = await params;
  const workspace = await prisma.business.findFirst({
    where: { id: workspaceId, ...workspaceAccess(actor.userId, "manage") },
    select: {
      owner: { select: { id: true, name: true, email: true } },
      members: {
        select: { role: true, canRecordExpenses: true, user: { select: { id: true, name: true, email: true } } },
        orderBy: { userId: "asc" },
      },
    },
  });

  return workspace ? Response.json(workspace) : workspaceNotFound();
}

export async function PUT(request: Request, { params }: WorkspaceContext) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const body = await request.json().catch(() => undefined);
  if (body === undefined) return Response.json({ message: "Send a valid JSON body." }, { status: 400 });

  const result = setWorkspaceMemberSchema.safeParse(body);
  if (!result.success) {
    return Response.json({ errors: z.flattenError(result.error) }, { status: 422 });
  }

  const { workspaceId } = await params;
  const { email, role } = result.data;

  return prisma.$transaction(async (tx) => {
    // The owner is stored on the workspace and cannot be assigned or replaced via membership.
    const [workspace] = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Business" WHERE id = ${workspaceId} AND "ownerId" = ${actor.userId} FOR UPDATE
    `;
    if (!workspace) return workspaceNotFound();

    const user = await tx.user.findUnique({ where: { email }, select: { id: true, emailVerified: true } });
    if (!user?.emailVerified) {
      return Response.json({ message: "A verified Majemu account is required." }, { status: 422 });
    }
    if (user.id === actor.userId) {
      return Response.json({ message: "The workspace owner already has full access." }, { status: 409 });
    }

    const member = await tx.businessMember.upsert({
      where: { businessId_userId: { businessId: workspaceId, userId: user.id } },
      create: { businessId: workspaceId, userId: user.id, role },
      update: { role },
      select: { userId: true, role: true },
    });

    return Response.json({ member });
  });
}
