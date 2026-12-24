import { z } from "zod";
import { answerTransferReview } from "@/lib/payments";
import { requireVerifiedUser } from "@/lib/workspaces";
import { transferReviewSchema } from "@/validations/payments";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: {
  params: Promise<{ workspaceId: string; invoiceId: string }>;
}) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const body = await request.json().catch(() => undefined);
  if (body === undefined) return Response.json({ message: "Send a valid JSON body." }, { status: 400 });
  const parsed = transferReviewSchema.safeParse(body);
  if (!parsed.success) return Response.json({ errors: z.flattenError(parsed.error) }, { status: 422 });

  const { workspaceId, invoiceId } = await params;
  const { status, ...result } = await answerTransferReview(workspaceId, invoiceId, actor.userId, parsed.data);
  return Response.json(result, { status });
}
