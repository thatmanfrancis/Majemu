import { removeFromWaitlist } from "@/lib/admin/changes";
import { adminOnly } from "@/lib/admin/session";

export const runtime = "nodejs";

export async function DELETE(_request: Request, { params }: { params: Promise<{ entryId: string }> }) {
  const refused = await adminOnly();
  if (refused) return refused;
  const removed = await removeFromWaitlist((await params).entryId);
  return removed ? new Response(null, { status: 204 }) : Response.json({ message: "They’re already off the waitlist." }, { status: 404 });
}
