import { currentNetwork, identifyVisitor, suggestIdea } from "@/lib/community";
import { communityIdeaSchema } from "@/validations/community";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const result = communityIdeaSchema.safeParse(await request.json().catch(() => undefined));
  if (!result.success) return Response.json({ message: result.error.issues[0].message }, { status: 422 });
  const { status, ...answer } = await suggestIdea(result.data.title, { visitorId: await identifyVisitor(), networkHash: await currentNetwork() });
  return Response.json(answer, { status });
}
