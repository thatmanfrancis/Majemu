import { z } from "zod";

export const publicInvoiceTokenSchema = z.uuidv4();

export const invoiceMessageSchema = z.strictObject({
  message: z.string().trim().max(500).transform((value) => value || null).nullable(),
});

/** The address is only needed when the client has none yet. */
export const emailInvoiceSchema = z.strictObject({ email: z.string().trim().toLowerCase().pipe(z.email("Enter an email address like name@business.com.").max(254)).optional() });

export const issuedInvoiceSchema = z.object({
  version: z.literal(1),
  number: z.string(),
  type: z.enum(["INVOICE", "QUOTE"]),
  issueDate: z.iso.date(),
  dueDate: z.iso.date().nullable(),
  currency: z.string().length(3),
  seller: z.object({ name: z.string(), address: z.string().nullable(), taxId: z.string().nullable() }),
  client: z.object({ name: z.string(), address: z.string().nullable() }),
  terms: z.string().nullable(),
  subtotal: z.string(),
  discount: z.string(),
  vatAmount: z.string(),
  whtAmount: z.string(),
  total: z.string(),
  style: z.object({
    layout: z.enum(["CLASSIC", "MODERN", "MINIMAL"]),
    brandColor: z.string(),
    logoUrl: z.string().nullable(),
  }),
  items: z.array(z.object({
    position: z.number(),
    description: z.string(),
    quantity: z.string(),
    unitPrice: z.string(),
    taxPct: z.string(),
    lineTotal: z.string(),
  })),
  installments: z.array(z.object({
    position: z.number(),
    title: z.string(),
    amount: z.string(),
    dueDate: z.iso.date().nullable(),
    requiresRelease: z.boolean(),
  })),
});

export type IssuedInvoice = z.infer<typeof issuedInvoiceSchema>;
