import { randomUUID } from "node:crypto";
import { adminOnly, currentAdmin } from "@/lib/admin/session";
import { deleteDraft, pauseCampaign, saveCampaign, sendTest, startCampaign } from "@/lib/campaigns";
import { campaignActionSchema, campaignSchema } from "@/validations/admin";

export const runtime = "nodejs";
export const maxDuration = 30;

type Context = { params: Promise<{ campaignId: string }> };

export async function PUT(request: Request, { params }: Context) {
  const refused = await adminOnly();
  if (refused) return refused;
  const result = campaignSchema.safeParse(await request.json().catch(() => undefined));
  if (!result.success) return Response.json({ message: result.error.issues[0].message }, { status: 422 });
  const { status, ...answer } = await saveCampaign((await params).campaignId, result.data);
  return Response.json(answer, { status });
}

export async function DELETE(_request: Request, { params }: Context) {
  const refused = await adminOnly();
  if (refused) return refused;
  const { status, message } = await deleteDraft((await params).campaignId);
  return Response.json({ message }, { status });
}

export async function POST(request: Request, { params }: Context) {
  const refused = await adminOnly();
  if (refused) return refused;
  const result = campaignActionSchema.safeParse(await request.json().catch(() => undefined));
  if (!result.success) return Response.json({ message: "Choose what to do with this campaign." }, { status: 422 });
  const { campaignId } = await params;
  const { action } = result.data;
  const { admin } = await currentAdmin();
  const { status, message } = await (action === "test" ? sendTest(campaignId, admin!, randomUUID()) : action === "send" ? startCampaign(campaignId) : pauseCampaign(campaignId, action === "pause"));
  return Response.json({ message }, { status });
}
