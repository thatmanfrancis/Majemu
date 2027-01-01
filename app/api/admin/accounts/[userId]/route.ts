import { closeAccount, reopenAccount } from "@/lib/admin/changes";
import { adminOnly } from "@/lib/admin/session";
import { accountActionSchema } from "@/validations/admin";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ userId: string }> }) {
  const refused = await adminOnly();
  if (refused) return refused;
  const result = accountActionSchema.safeParse(await request.json().catch(() => undefined));
  if (!result.success) return Response.json({ message: "Choose what to do with this account." }, { status: 422 });
  const { userId } = await params;
  const { status, message } = await (result.data.action === "close" ? closeAccount(userId) : reopenAccount(userId));
  return Response.json({ message }, { status });
}
