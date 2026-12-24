import { currentVisitor, deletePost } from "@/lib/community";

export const runtime = "nodejs";

export async function DELETE(_request: Request, { params }: { params: Promise<{ postId: string }> }) {
  const visitorId = await currentVisitor();
  const deleted = visitorId !== null && (await deletePost((await params).postId, visitorId));
  return deleted ? new Response(null, { status: 204 }) : Response.json({ message: "That isn’t yours to delete, or it’s already gone." }, { status: 404 });
}
