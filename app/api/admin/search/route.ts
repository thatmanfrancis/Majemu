import { searchEverything } from "@/lib/admin/data";
import { adminOnly } from "@/lib/admin/session";
import { searchSchema } from "@/validations/admin";

export const runtime = "nodejs";

/** A POST, so that the names and emails people look for stay out of the server's address logs. */
export async function POST(request: Request) {
  const refused = await adminOnly();
  if (refused) return refused;
  const result = searchSchema.safeParse(await request.json().catch(() => undefined));
  if (!result.success) return Response.json({ message: "Type something to look for." }, { status: 422 });
  return Response.json({ groups: await searchEverything(result.data.search) });
}
