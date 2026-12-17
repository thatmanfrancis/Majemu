import { z } from "zod";
import { minorUnitsSchema, taxRateSchema } from "./invoices";

const nullableText = (limit: number) => z.string().trim().min(1).max(limit).nullable().optional();

export const clientSchema = z.strictObject({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)).nullable().optional(),
  phone: nullableText(30),
  address: nullableText(500),
  notes: nullableText(4000),
  whatsappNumber: z.string().regex(/^\+[1-9]\d{7,14}$/).nullable().optional(),
});

export const updateClientSchema = clientSchema.partial().refine(
  (data) => Object.keys(data).length > 0, "Provide at least one field to update.",
);

export const itemSchema = z.strictObject({
  name: z.string().trim().min(1).max(120),
  description: nullableText(500),
  unitPrice: minorUnitsSchema,
  taxPct: taxRateSchema.optional(),
});

export const updateItemSchema = itemSchema.partial().refine(
  (data) => Object.keys(data).length > 0, "Provide at least one field to update.",
);
