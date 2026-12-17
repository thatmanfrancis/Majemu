import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { issuedInvoiceSchema } from "@/validations/issued-invoices";

const receiptFields = {
  id: true,
  issuedAt: true,
  balanceAfter: true,
  termsSnapshot: true,
  invoiceSnapshot: true,
  payment: { select: {
    amount: true, currency: true, method: true, paidAt: true, confirmedBy: true,
    allocations: { orderBy: { installment: { position: "asc" } }, select: {
      amount: true, installment: { select: { title: true, position: true } },
    } },
  } },
} satisfies Prisma.PaymentReceiptSelect;

type Receipt = Prisma.PaymentReceiptGetPayload<{ select: typeof receiptFields }>;

function serializeReceipt(receipt: Receipt) {
  const snapshot = issuedInvoiceSchema.safeParse(receipt.invoiceSnapshot);
  if (!snapshot.success) return null;
  return {
    id: receipt.id,
    issuedAt: receipt.issuedAt,
    balanceAfter: receipt.balanceAfter.toString(),
    terms: receipt.termsSnapshot,
    invoice: { number: snapshot.data.number, seller: snapshot.data.seller, client: snapshot.data.client },
    payment: {
      ...receipt.payment,
      amount: receipt.payment.amount.toString(),
      allocations: receipt.payment.allocations.map(({ amount, installment }) => ({
        ...installment, amount: amount.toString(),
      })),
    },
  };
}

export async function getPublicReceipt(token: string, receiptId: string) {
  const receipt = await prisma.paymentReceipt.findFirst({
    where: { id: receiptId, payment: {
      status: "SUCCESS",
      invoice: { publicToken: token, sentAt: { not: null }, status: { in: ["SENT", "PART_PAID", "PAID"] } },
    } },
    select: receiptFields,
  });
  return receipt ? serializeReceipt(receipt) : null;
}
