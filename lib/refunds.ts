import "server-only";
import { prisma } from "@/lib/prisma";
import { workspaceAccess } from "@/lib/workspaces";
import type { ManualRefund } from "@/validations/payments";

const provider = "MANUAL";
const lagosDay = (date: Date) => new Date(date.getTime() + 60 * 60_000).toISOString().slice(0, 10);

/**
 * Records money the business has already sent back to a client. Nothing moves here.
 * The payment, its receipt and the invoice's balance stay as they were, so nobody is asked to pay the same money again.
 */
export async function recordManualRefund(workspaceId: string, invoiceId: string, userId: string, input: ManualRefund) {
  return prisma.$transaction(async (tx) => {
    const workspace = await tx.business.findFirst({ where: { id: workspaceId, ...workspaceAccess(userId, "manage") }, select: { id: true } });
    if (!workspace) return { status: 404, message: "Invoice not found." } as const;
    // Refunds of one invoice wait for each other, so two at once can't return more than was paid.
    await tx.$queryRaw`SELECT id FROM "Invoice" WHERE id = ${invoiceId} AND "businessId" = ${workspaceId} FOR UPDATE`;
    const payment = await tx.payment.findFirst({
      where: { id: input.paymentId, invoiceId, status: "SUCCESS", invoice: { businessId: workspaceId, type: "INVOICE" } },
      select: { id: true, amount: true, paidAt: true, refunds: { where: { status: { not: "FAILED" } }, select: { amount: true } } },
    });
    if (!payment) return { status: 404, message: "Payment not found." } as const;

    const amount = BigInt(input.amount);
    const previous = await tx.paymentRefund.findUnique({
      where: { provider_providerRef: { provider, providerRef: input.requestId } },
      select: { id: true, paymentId: true, amount: true },
    });
    if (previous) {
      return previous.paymentId === payment.id && previous.amount === amount
        ? ({ status: 200, refundId: previous.id } as const)
        : ({ status: 409, message: "This request ID was already used for a different refund." } as const);
    }

    const left = payment.refunds.reduce((sum, refund) => sum - refund.amount, payment.amount);
    if (amount > left) {
      return { status: 409, message: left > 0n ? "That’s more than what’s left of this payment." : "You’ve already sent all of this payment back." } as const;
    }
    const refundedAt = input.refundedAt ? new Date(input.refundedAt) : new Date();
    if (refundedAt > new Date()) return { status: 422, message: "The date can’t be in the future." } as const;
    if (payment.paidAt && lagosDay(refundedAt) < lagosDay(payment.paidAt)) return { status: 422, message: "The date can’t be before they paid you." } as const;
    // On the day of the payment, the time of day isn't known. It was after the money came in.
    const completedAt = payment.paidAt && refundedAt < payment.paidAt ? payment.paidAt : refundedAt;

    const refund = await tx.paymentRefund.create({
      data: { paymentId: payment.id, amount, status: "SUCCEEDED", provider, providerRef: input.requestId, reason: input.reason, completedAt },
      select: { id: true },
    });
    await tx.invoiceEvent.create({
      data: { invoiceId, type: "REFUNDED", metaJson: { paymentId: payment.id, refundId: refund.id, amount: input.amount, recordedById: userId } },
    });
    return { status: 201, refundId: refund.id } as const;
  });
}
