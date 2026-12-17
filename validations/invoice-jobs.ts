import { z } from "zod";

export const reminderSchema = z.strictObject({
  scheduledAt: z.iso.datetime({ offset: true }),
  installmentId: z.string().min(1).max(128).optional(),
});

export const recurringInvoiceSchema = z.strictObject({
  templateId: z.string().min(1).max(128),
  nextIssueDate: z.iso.date(),
});

export const recurringActionSchema = z.strictObject({
  action: z.enum(["PAUSE", "RESUME", "SKIP", "END"]),
});
