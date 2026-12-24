import { z } from "zod";
import { addPost, currentNetwork, currentVisitor, identifyVisitor, listComments } from "@/lib/community";
import { communityListSchema, communityPostSchema } from "@/validations/community";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const query = communityListSchema.parse(Object.fromEntries(new URL(request.url).searchParams));
  return Response.json(await listComments(await currentVisitor(), query), { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const result = communityPostSchema.safeParse(await request.json().catch(() => undefined));
  if (!result.success) return Response.json({ message: result.error.issues[0].message, errors: z.flattenError(result.error) }, { status: 422 });
  const { status, ...answer } = await addPost({ ...result.data, visitorId: await identifyVisitor(), networkHash: await currentNetwork() });
  return Response.json(answer, { status });
}
