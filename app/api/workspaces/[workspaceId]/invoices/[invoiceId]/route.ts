import { z } from "zod";
import { invoiceDetails, saveInvoiceDraft, serializeInvoice } from "@/lib/invoices";
import { prisma } from "@/lib/prisma";
import { requireVerifiedUser, workspaceAccess, workspaceNotFound } from "@/lib/workspaces";
import { invoiceDraftSchema } from "@/validations/invoices";

export const runtime = "nodejs";

type InvoiceContext = { params: Promise<{ workspaceId: string; invoiceId: string }> };

export async function GET(_request: Request, { params }: InvoiceContext) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const { workspaceId, invoiceId } = await params;
  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, businessId: workspaceId, business: workspaceAccess(actor.userId, "read") },
    select: invoiceDetails,
  });

  return invoice ? Response.json({ invoice: serializeInvoice(invoice) }) : workspaceNotFound();
}

export async function PUT(request: Request, { params }: InvoiceContext) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const body = await request.json().catch(() => undefined);
  if (body === undefined) return Response.json({ message: "Send a valid JSON body." }, { status: 400 });
  const result = invoiceDraftSchema.safeParse(body);
  if (!result.success) return Response.json({ errors: z.flattenError(result.error) }, { status: 422 });

  const { workspaceId, invoiceId } = await params;
  const saved = await saveInvoiceDraft(workspaceId, actor.userId, result.data, invoiceId);
  return "invoice" in saved
    ? Response.json({ invoice: saved.invoice }, { status: saved.status })
    : Response.json({ message: saved.message }, { status: saved.status });
}
