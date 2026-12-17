import { z } from "zod";

export const bankTransferDetailsSchema = z.strictObject({
  bankCode: z.string().regex(/^\d{3,6}$/, "Enter the Nigerian bank code."),
  bankName: z.string().trim().min(1).max(100),
  accountNumber: z.string().regex(/^\d{10}$/, "Enter a 10-digit Nigerian account number."),
  accountName: z.string().trim().min(1).max(120),
});

export const transferReportSchema = z.strictObject({
  reference: z.string().regex(/^MJM-[A-F0-9]{16}$/),
  check: z.boolean().optional(),
});
