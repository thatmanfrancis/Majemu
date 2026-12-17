import { releaseInvoiceInstallment } from "@/lib/invoice-sharing";
import { requireVerifiedUser } from "@/lib/workspaces";

export const runtime = "nodejs";

export async function POST(_request: Request, { params }: {
  params: Promise<{ workspaceId: string; invoiceId: string; installmentId: string }>;
}) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const { workspaceId, invoiceId, installmentId } = await params;
  const { status, ...result } = await releaseInvoiceInstallment(workspaceId, invoiceId, installmentId, actor.userId);
  return Response.json(result, { status });
}
