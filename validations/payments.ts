import { z } from "zod";
import { minorUnitsSchema } from "./invoices";

export const checkoutSchema = z.strictObject({
  scope: z.enum(["NEXT_INSTALLMENT", "FULL_BALANCE"]),
});

export const manualPaymentSchema = z.strictObject({
  requestId: z.uuidv4(),
  amount: minorUnitsSchema.refine((amount) => amount !== "0", "Enter a positive payment amount."),
  method: z.enum(["TRANSFER", "CASH", "CARD", "MANUAL"]),
  paidAt: z.iso.datetime({ offset: true }).optional(),
  transferReference: z.string().regex(/^MJM-[A-F0-9]{16}$/).optional(),
  bankTransactionReference: z.string().trim().min(6).max(120).optional(),
  separatePayment: z.boolean().optional(),
}).refine((data) => !data.transferReference || data.method === "TRANSFER", {
  path: ["method"], message: "A reported transfer must be recorded as a transfer.",
});

export const transferReviewSchema = z.strictObject({
  transferReference: z.string().regex(/^MJM-[A-F0-9]{16}$/),
  samePayment: z.boolean(),
});

export const missingTransferSchema = z.strictObject({
  transferReference: z.string().regex(/^MJM-[A-F0-9]{16}$/),
});

export const manualRefundSchema = z.strictObject({
  requestId: z.uuidv4(),
  paymentId: z.string().min(1).max(128),
  amount: minorUnitsSchema.refine((amount) => amount !== "0", "Enter the amount you sent back."),
  refundedAt: z.iso.datetime({ offset: true }).optional(),
  reason: z.string().trim().min(1).max(200).optional(),
});
export type ManualRefund = z.infer<typeof manualRefundSchema>;
