import { z } from "zod";
import { recordManualRefund } from "@/lib/refunds";
import { requireVerifiedUser } from "@/lib/workspaces";
import { manualRefundSchema } from "@/validations/payments";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ workspaceId: string; invoiceId: string }> }) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const body = await request.json().catch(() => undefined);
  if (body === undefined) return Response.json({ message: "Send a valid JSON body." }, { status: 400 });
  const result = manualRefundSchema.safeParse(body);
  if (!result.success) return Response.json({ errors: z.flattenError(result.error) }, { status: 422 });

  const { workspaceId, invoiceId } = await params;
  const { status, ...answer } = await recordManualRefund(workspaceId, invoiceId, actor.userId, result.data);
  return Response.json(answer, { status });
}
