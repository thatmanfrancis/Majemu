import { adminOnly } from "@/lib/admin/session";
import { sendMessage } from "@/lib/campaigns";
import { messageSchema } from "@/validations/admin";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(request: Request) {
  const refused = await adminOnly();
  if (refused) return refused;
  const result = messageSchema.safeParse(await request.json().catch(() => undefined));
  if (!result.success) return Response.json({ message: result.error.issues[0].message }, { status: 422 });
  const { status, message } = await sendMessage(result.data);
  return Response.json({ message }, { status });
}
