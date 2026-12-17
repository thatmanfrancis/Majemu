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
}).refine((data) => !data.transferReference || (data.method === "TRANSFER" && data.bankTransactionReference), {
  path: ["bankTransactionReference"], message: "A reported transfer requires its bank transaction reference.",
});

