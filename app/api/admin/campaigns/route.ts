import { adminOnly } from "@/lib/admin/session";
import { saveCampaign } from "@/lib/campaigns";
import { campaignSchema } from "@/validations/admin";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const refused = await adminOnly();
  if (refused) return refused;
  const result = campaignSchema.safeParse(await request.json().catch(() => undefined));
  if (!result.success) return Response.json({ message: result.error.issues[0].message }, { status: 422 });
  const { status, ...answer } = await saveCampaign(null, result.data);
  return Response.json(answer, { status });
}
