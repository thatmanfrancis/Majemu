import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { saveInvoiceDraft } from "@/lib/invoices";
import { requireVerifiedUser, workspaceAccess, workspaceNotFound } from "@/lib/workspaces";
import { invoiceDraftSchema } from "@/validations/invoices";

export const runtime = "nodejs";

type WorkspaceContext = { params: Promise<{ workspaceId: string }> };

export async function GET(_request: Request, { params }: WorkspaceContext) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const { workspaceId } = await params;
  const workspace = await prisma.business.findFirst({
    where: { id: workspaceId, ...workspaceAccess(actor.userId, "read") },
    select: { invoices: {
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { id: true, number: true, type: true, status: true, issueDate: true, total: true, balance: true, currency: true,
        _count: { select: { paymentAccounts: { where: { provider: "DIRECT_BANK", checkoutState: { in: ["REPORTED", "REVIEW"] } } } } } },
    } },
  });
  if (!workspace) return workspaceNotFound();

  return Response.json({ invoices: workspace.invoices.map(({ _count, ...invoice }) => ({
    ...invoice, total: invoice.total.toString(), balance: invoice.balance.toString(), waitingTransfers: _count.paymentAccounts,
  })) });
}

export async function POST(request: Request, { params }: WorkspaceContext) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const body = await request.json().catch(() => undefined);
  if (body === undefined) return Response.json({ message: "Send a valid JSON body." }, { status: 400 });
  const result = invoiceDraftSchema.safeParse(body);
  if (!result.success) return Response.json({ errors: z.flattenError(result.error) }, { status: 422 });

  const { workspaceId } = await params;
  const saved = await saveInvoiceDraft(workspaceId, actor.userId, result.data);
  return "invoice" in saved
    ? Response.json({ invoice: saved.invoice }, { status: saved.status })
    : Response.json({ message: saved.message }, { status: saved.status });
}
