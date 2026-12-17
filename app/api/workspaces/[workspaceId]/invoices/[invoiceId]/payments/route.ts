import { z } from "zod";
import { recordManualPayment } from "@/lib/payments";
import { prisma } from "@/lib/prisma";
import { requireVerifiedUser, workspaceAccess, workspaceNotFound } from "@/lib/workspaces";
import { manualPaymentSchema } from "@/validations/payments";

export const runtime = "nodejs";

type PaymentContext = { params: Promise<{ workspaceId: string; invoiceId: string }> };

export async function GET(_request: Request, { params }: PaymentContext) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const { workspaceId, invoiceId } = await params;
  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, businessId: workspaceId, business: workspaceAccess(actor.userId, "read") },
    select: {
      payments: { orderBy: [{ paidAt: "desc" }, { id: "desc" }], select: {
        id: true, amount: true, currency: true, method: true, status: true,
        paidAt: true, confirmedBy: true, recordedById: true, receipt: { select: { id: true } },
      } },
      paymentAccounts: { where: { provider: "DIRECT_BANK" }, select: {
        providerRef: true, checkoutScope: true, checkoutState: true, expectedAmount: true,
      } },
    },
  });
  if (!invoice) return workspaceNotFound();

  return Response.json({
    payments: invoice.payments.map(({ amount, ...payment }) => ({ ...payment, amount: amount.toString() })),
    checkoutAttempts: invoice.paymentAccounts.map(({ expectedAmount, ...attempt }) => ({ ...attempt, expectedAmount: expectedAmount.toString() })),
  });
}

export async function POST(request: Request, { params }: PaymentContext) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const body = await request.json().catch(() => undefined);
  if (body === undefined) return Response.json({ message: "Send a valid JSON body." }, { status: 400 });
  const result = manualPaymentSchema.safeParse(body);
  if (!result.success) return Response.json({ errors: z.flattenError(result.error) }, { status: 422 });

  const { workspaceId, invoiceId } = await params;
  const { status, ...payment } = await recordManualPayment(workspaceId, invoiceId, actor.userId, result.data);
  return Response.json(payment, { status });
}
