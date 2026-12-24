import { identifyVisitor, setLike } from "@/lib/community";

export const runtime = "nodejs";

type Context = { params: Promise<{ postId: string }> };

async function answer({ params }: Context, liked: boolean) {
  const likes = await setLike((await params).postId, await identifyVisitor(), liked);
  return likes === null ? Response.json({ message: "That comment is no longer here." }, { status: 404 }) : Response.json({ likes, liked });
}

export const PUT = (_request: Request, context: Context) => answer(context, true);
export const DELETE = (_request: Request, context: Context) => answer(context, false);
