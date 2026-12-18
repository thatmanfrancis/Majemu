import { z } from "zod";
import { minorUnitsSchema } from "@/validations/invoices";

export const expenseSchema = z.strictObject({
  amount: minorUnitsSchema.refine((value) => value !== "0", "Enter a positive amount."),
  incurredOn: z.iso.date(),
  vendor: z.string().trim().min(1).max(120),
  category: z.string().trim().min(1).max(80),
  notes: z.string().trim().max(2000).nullable().optional(),
  invoiceId: z.string().min(1).max(128).nullable().optional(),
});
export const expensePermissionSchema = z.strictObject({ canRecordExpenses: z.boolean() });
export const financialMonthSchema = z.string().regex(/^[1-9]\d{3}-(0[1-9]|1[0-2])$/);
export type ExpenseInput = z.infer<typeof expenseSchema>;

export const expenseRequestKeySchema = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
const financialActivityType = z.enum(["PAYMENT", "REFUND", "EXPENSE"]);

export const financialActivityQuerySchema = z.strictObject({
  month: financialMonthSchema,
  type: financialActivityType.optional(),
  currency: z.string().regex(/^[A-Za-z]{3}$/).transform(value => value.toUpperCase()).optional(),
  limit: z.string().regex(/^(?:[1-9][0-9]?|100)$/).transform(Number).optional(),
  cursor: z.string().max(512).optional(),
});

export const financialActivityCursorSchema = z.object({
  date: z.iso.date(),
  type: financialActivityType,
  id: z.string().min(1).max(128),
});
