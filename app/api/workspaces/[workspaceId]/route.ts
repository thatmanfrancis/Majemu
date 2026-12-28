import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireVerifiedUser, workspaceAccess, workspaceNotFound, workspaceProfile } from "@/lib/workspaces";
import { updateWorkspaceSchema } from "@/validations/workspaces";

export const runtime = "nodejs";

type WorkspaceContext = { params: Promise<{ workspaceId: string }> };

export async function GET(_request: Request, { params }: WorkspaceContext) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const { workspaceId } = await params;
  const workspace = await prisma.business.findFirst({
    where: { id: workspaceId, ...workspaceAccess(actor.userId, "read") },
    select: workspaceProfile,
  });

  return workspace ? Response.json({ workspace }) : workspaceNotFound();
}

export async function PATCH(request: Request, { params }: WorkspaceContext) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const body = await request.json().catch(() => undefined);
  if (body === undefined) return Response.json({ message: "Send a valid JSON body." }, { status: 400 });

  const result = updateWorkspaceSchema.safeParse(body);
  if (!result.success) {
    return Response.json({ errors: z.flattenError(result.error) }, { status: 422 });
  }

  const { workspaceId } = await params;
  // Keep the role check in the write query so a revoked admin cannot update from a stale read.
  const workspace = await prisma.$transaction(async (tx) => {
    const [saved] = await tx.business.updateManyAndReturn({
      where: { id: workspaceId, ...workspaceAccess(actor.userId, "manage") },
      data: result.data,
      select: workspaceProfile,
    });
    // The invoice look may still hold an older logo, which would win over the new one.
    if (saved && result.data.logoUrl !== undefined) {
      await tx.$executeRaw`UPDATE "Business" SET "invoiceStyle" = "invoiceStyle" - 'logoUrl' WHERE id = ${workspaceId} AND jsonb_typeof("invoiceStyle") = 'object'`;
    }
    return saved;
  });

  return workspace ? Response.json({ workspace }) : workspaceNotFound();
}
