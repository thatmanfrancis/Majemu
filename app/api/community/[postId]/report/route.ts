import { identifyVisitor, reportPost } from "@/lib/community";

export const runtime = "nodejs";

export async function POST(_request: Request, { params }: { params: Promise<{ postId: string }> }) {
  const reported = await reportPost((await params).postId, await identifyVisitor());
  return reported ? new Response(null, { status: 204 }) : Response.json({ message: "That comment is no longer here." }, { status: 404 });
}
