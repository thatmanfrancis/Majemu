import { dismissEmail, sendAgain } from "@/lib/admin/changes";
import { adminOnly } from "@/lib/admin/session";
import { emailActionSchema } from "@/validations/admin";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ emailId: string }> }) {
  const refused = await adminOnly();
  if (refused) return refused;
  const result = emailActionSchema.safeParse(await request.json().catch(() => undefined));
  if (!result.success) return Response.json({ message: "Choose what to do with this email." }, { status: 422 });
  const { emailId } = await params;
  const { status, message } = await (result.data.action === "send" ? sendAgain(emailId) : dismissEmail(emailId));
  return Response.json({ message }, { status });
}
