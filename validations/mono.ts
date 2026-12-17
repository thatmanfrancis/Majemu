import { z } from "zod";

export const monoConnectSchema = z.strictObject({ code: z.string().trim().min(8).max(512).optional() });

export const monoAccountIdSchema = z.string().regex(/^[A-Za-z0-9_-]{8,128}$/);

export const monoBankAccountSchema = z.object({
  account: z.object({
    name: z.string().optional(),
    account_number: z.string().regex(/^\d{10}$/),
    currency: z.literal("NGN"),
    institution: z.object({ name: z.string().optional(), bank_code: z.string().regex(/^\d{3,6}$/) }),
  }),
});

const creditSchema = z.object({
  id: z.string().min(1).max(128).optional(),
  _id: z.string().min(1).max(128).optional(),
  type: z.literal("credit"),
  amount: z.number().int().positive().safe(),
  narration: z.string(),
  date: z.iso.datetime({ offset: true }),
}).transform(({ id, _id, ...credit }, context) => {
  const transactionId = id ?? _id;
  if (!transactionId) {
    context.addIssue({ code: "custom", message: "Missing bank transaction ID" });
    return z.NEVER;
  }
  return { ...credit, transactionId };
});

export const monoTransactionsSchema = z.union([
  z.array(z.unknown()),
  z.object({ transactions: z.array(z.unknown()) }).transform(({ transactions }) => transactions),
]);
export const parseMonoCredit = (credit: unknown) => creditSchema.safeParse(credit).data;
