import { cancelInvite } from "@/lib/team";
import { requireVerifiedUser, workspaceNotFound } from "@/lib/workspaces";

export const runtime = "nodejs";

export async function DELETE(_request: Request, { params }: { params: Promise<{ workspaceId: string; inviteId: string }> }) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const { workspaceId, inviteId } = await params;
  return (await cancelInvite(workspaceId, actor.userId, inviteId)) ? new Response(null, { status: 204 }) : workspaceNotFound();
}
