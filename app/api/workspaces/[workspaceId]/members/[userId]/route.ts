import { prisma } from "@/lib/prisma";
import { requireVerifiedUser, workspaceNotFound } from "@/lib/workspaces";

export const runtime = "nodejs";

export async function DELETE(_request: Request, { params }: {
  params: Promise<{ workspaceId: string; userId: string }>;
}) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const { workspaceId, userId } = await params;
  const result = await prisma.businessMember.deleteMany({
    where: { businessId: workspaceId, userId, business: { ownerId: actor.userId } },
  });

  return result.count ? new Response(null, { status: 204 }) : workspaceNotFound();
}
