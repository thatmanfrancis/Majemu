import { changeIdea, deleteIdea } from "@/lib/admin/changes";
import { adminOnly } from "@/lib/admin/session";
import { changeIdeaSchema } from "@/validations/admin";

export const runtime = "nodejs";

type IdeaContext = { params: Promise<{ ideaId: string }> };

export async function PATCH(request: Request, { params }: IdeaContext) {
  const refused = await adminOnly();
  if (refused) return refused;
  const result = changeIdeaSchema.safeParse(await request.json().catch(() => undefined));
  if (!result.success) return Response.json({ message: result.error.issues[0].message }, { status: 422 });
  const changed = await changeIdea((await params).ideaId, result.data);
  return changed ? Response.json({ changed }) : Response.json({ message: "That idea was deleted." }, { status: 404 });
}

export async function DELETE(_request: Request, { params }: IdeaContext) {
  const refused = await adminOnly();
  if (refused) return refused;
  const deleted = await deleteIdea((await params).ideaId);
  return deleted ? new Response(null, { status: 204 }) : Response.json({ message: "Take it off the page first, then delete it." }, { status: 409 });
}
