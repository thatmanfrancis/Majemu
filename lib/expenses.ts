import "server-only";
import type { Expense, Prisma } from "@prisma/client";
import { openOwner } from "@/lib/close-account";
import type { ExpenseInput } from "@/validations/expenses";

export function expenseRecordingAccess(userId: string): Prisma.BusinessWhereInput {
  return { ...openOwner, OR: [{ ownerId: userId }, { members: { some: {
    userId, OR: [{ role: "ADMIN" }, { canRecordExpenses: true }],
  } } }] };
}

export function expenseValues(input: ExpenseInput) {
  return {
    amount: BigInt(input.amount), incurredOn: new Date(input.incurredOn),
    vendor: input.vendor, category: input.category,
    notes: input.notes ?? null, invoiceId: input.invoiceId ?? null,
  };
}

export function serializeExpense({ requestKey: _requestKey, requestHash: _requestHash, revision: _revision, ...expense }: Expense) {
  return { ...expense, amount: expense.amount.toString(), incurredOn: expense.incurredOn.toISOString().slice(0, 10) };
}

export async function expenseInvoiceExists(tx: Prisma.TransactionClient, businessId: string, invoiceId?: string | null) {
  if (!invoiceId) return true;
  return Boolean(await tx.invoice.findFirst({
    where: { id: invoiceId, businessId, type: "INVOICE" }, select: { id: true },
  }));
}


export function expenseSnapshot(expense: ReturnType<typeof expenseValues>) {
  return {
    amount: expense.amount.toString(),
    incurredOn: expense.incurredOn.toISOString().slice(0, 10),
    vendor: expense.vendor,
    category: expense.category,
    notes: expense.notes,
    invoiceId: expense.invoiceId,
  };
}
