import { z } from "zod";
import { findRecordedMatch, recordManualPayment } from "@/lib/payments";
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
      id: true, publicToken: true, currency: true, total: true, amountPaid: true, balance: true,
      payments: { orderBy: [{ paidAt: "desc" }, { id: "desc" }], select: {
        id: true, amount: true, currency: true, method: true, status: true,
        paidAt: true, confirmedBy: true, recordedById: true, receipt: { select: { id: true } },
      } },
      paymentAccounts: { where: { provider: "DIRECT_BANK" }, orderBy: { createdAt: "desc" }, select: {
        id: true, createdAt: true, heldPaidAt: true, bankName: true, accountNumber: true, providerRef: true, checkoutScope: true, checkoutState: true, expectedAmount: true,
      } },
    },
  });
  if (!invoice) return workspaceNotFound();

  const checkoutAttempts = await Promise.all(invoice.paymentAccounts.map(async ({ id, expectedAmount, ...attempt }) => {
    // A held transfer shows the seller which recorded payment it may repeat.
    const recorded = attempt.checkoutState === "REVIEW"
      ? await findRecordedMatch(prisma, { id, invoiceId: invoice.id, expectedAmount, createdAt: attempt.createdAt }) : null;
    return { ...attempt, expectedAmount: expectedAmount.toString(), recordedPaidAt: recorded?.paidAt ?? null };
  }));
  return Response.json({
    currency: invoice.currency, total: invoice.total.toString(),
    amountPaid: invoice.amountPaid.toString(), balance: invoice.balance.toString(),
    payments: invoice.payments.map(({ amount, receipt, ...payment }) => ({
      ...payment, receipt, amount: amount.toString(),
      receiptPath: receipt ? `/invoice/${invoice.publicToken}/receipts/${receipt.id}` : null,
    })),
    checkoutAttempts,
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
