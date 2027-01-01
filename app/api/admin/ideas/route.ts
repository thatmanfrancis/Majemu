import { addIdea } from "@/lib/admin/changes";
import { adminOnly } from "@/lib/admin/session";
import { communityIdeaSchema } from "@/validations/community";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const refused = await adminOnly();
  if (refused) return refused;
  const result = communityIdeaSchema.safeParse(await request.json().catch(() => undefined));
  if (!result.success) return Response.json({ message: result.error.issues[0].message }, { status: 422 });
  return Response.json({ idea: await addIdea(result.data.title) }, { status: 201 });
}
