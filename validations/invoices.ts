import { z } from "zod";
import { logoUrlSchema } from "@/validations/logo";

export const minorUnitsSchema = z.string().regex(/^(0|[1-9]\d{0,11})$/, "Enter a non-negative minor-unit amount.");
export const taxRateSchema = z.string().regex(/^\d{1,3}(?:\.\d{1,4})?$/)
  .refine((value) => Number(value) <= 100, "Tax must be between 0% and 100%.");

export const invoiceStyleSchema = z.strictObject({
  layout: z.enum(["CLASSIC", "MODERN", "MINIMAL"]).optional(),
  brandColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  logoUrl: logoUrlSchema.nullable().optional(),
});

const lineSchema = z.strictObject({
  itemId: z.string().min(1).max(128).optional(),
  description: z.string().trim().min(1).max(500).optional(),
  qty: z.string().regex(/^\d{1,7}(?:\.\d{1,4})?$/).refine((value) => Number(value) > 0, "Enter a positive quantity."),
  unitPrice: minorUnitsSchema.optional(),
  taxPct: taxRateSchema.optional(),
}).refine((line) => Boolean(line.itemId || (line.description && line.unitPrice !== undefined)),
  "Enter a description and unit price, or select a saved item.");

const installmentSchema = z.strictObject({
  title: z.string().trim().min(1).max(120),
  basisPoints: z.number().int().min(1).max(10_000),
  dueDate: z.iso.date().optional(),
  requiresRelease: z.boolean().default(false),
});

export const invoiceDraftSchema = z.strictObject({
  clientId: z.string().min(1).max(128),
  number: z.string().trim().min(1).max(80).optional(),
  type: z.enum(["INVOICE", "QUOTE"]).default("INVOICE"),
  /** The quote a new invoice is made from. */
  quoteId: z.string().min(1).max(128).optional(),
  issueDate: z.iso.date(),
  dueDate: z.iso.date().nullable().optional(),
  discount: minorUnitsSchema.default("0"),
  discountBasisPoints: z.number().int().min(0).max(10_000).optional(),
  notes: z.string().trim().max(4000).nullable().optional(),
  terms: z.string().trim().max(4000).nullable().optional(),
  message: z.string().trim().max(500).nullable().optional(),
  receiptChannels: z.array(z.enum(["EMAIL", "WHATSAPP"])).max(2).default([]),
  notifyOnFirstView: z.boolean().default(false),
  reminderDaysBefore: z.array(z.number().int().min(1).max(30)).max(5).default([]),
  style: invoiceStyleSchema.nullable().optional(),
  items: z.array(lineSchema).min(1).max(100),
  installments: z.array(installmentSchema).max(12).default([]),
}).superRefine((draft, context) => {
  if (draft.discount !== "0" && draft.discountBasisPoints !== undefined) {
    context.addIssue({ code: "custom", path: ["discount"], message: "Choose a fixed or percentage discount." });
  }
  if (draft.dueDate && draft.dueDate < draft.issueDate) {
    context.addIssue({ code: "custom", path: ["dueDate"], message: "Due date must be on or after the issue date." });
  }
  if (draft.installments.length && draft.installments.reduce((total, line) => total + line.basisPoints, 0) !== 10_000) {
    context.addIssue({ code: "custom", path: ["installments"], message: "Installment percentages must add up to 100%." });
  }
  if (new Set(draft.reminderDaysBefore).size !== draft.reminderDaysBefore.length) {
    context.addIssue({ code: "custom", path: ["reminderDaysBefore"], message: "Choose each reminder day once." });
  }
  if (draft.reminderDaysBefore.length && !draft.dueDate && !draft.installments.some((installment) => installment.dueDate)) {
    context.addIssue({ code: "custom", path: ["reminderDaysBefore"], message: "Add a due date to send reminders before it." });
  }
  if (new Set(draft.receiptChannels).size !== draft.receiptChannels.length) {
    context.addIssue({ code: "custom", path: ["receiptChannels"], message: "Choose each receipt channel once." });
  }
});

export type InvoiceDraft = z.infer<typeof invoiceDraftSchema>;
