import { z } from "zod";
import { expenseInvoiceExists, expenseSnapshot, expenseValues, serializeExpense } from "@/lib/expenses";
import { prisma } from "@/lib/prisma";
import { requireVerifiedUser, workspaceAccess, workspaceNotFound } from "@/lib/workspaces";
import { expenseSchema } from "@/validations/expenses";

type Context = { params: Promise<{ workspaceId: string; expenseId: string }> };
export const runtime = "nodejs";

export async function GET(_request: Request, { params }: Context) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;
  const { workspaceId, expenseId } = await params;
  const expense = await prisma.expense.findFirst({
    where: { id: expenseId, businessId: workspaceId, business: workspaceAccess(actor.userId, "manage") },
    include: { receipt: { select: { contentType: true, size: true } } },
  });
  return expense ? Response.json({ expense: serializeExpense(expense) }) : workspaceNotFound();
}

export async function PUT(request: Request, { params }: Context) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;
  const parsed = expenseSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ errors: z.flattenError(parsed.error) }, { status: 422 });
  const { workspaceId, expenseId } = await params;

  return prisma.$transaction(async (tx) => {
    const where = { id: expenseId, businessId: workspaceId, voidedAt: null, business: workspaceAccess(actor.userId, "manage") };
    const previous = await tx.expense.findFirst({ where });
    if (!previous) return workspaceNotFound();
    if (!await expenseInvoiceExists(tx, workspaceId, parsed.data.invoiceId)) {
      return Response.json({ message: "Choose an invoice from this workspace." }, { status: 422 });
    }
    const values = expenseValues(parsed.data);
    const before = expenseSnapshot(previous);
    const after = expenseSnapshot(values);
    if (JSON.stringify(before) === JSON.stringify(after)) return Response.json({ expense: serializeExpense(previous) });

    // Compare the revision so the audit entry always describes the actual overwritten values.
    const [expense] = await tx.expense.updateManyAndReturn({
      where: { ...where, revision: previous.revision },
      data: { ...values, revision: { increment: 1 } },
    });
    if (!expense) return Response.json({ message: "Expense changed. Reload it and try again." }, { status: 409 });
    await tx.expenseEvent.create({
      data: { expenseId, actorId: actor.userId, type: "UPDATED", before, after },
    });
    return Response.json({ expense: serializeExpense(expense) });
  });
}

export async function DELETE(_request: Request, { params }: Context) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;
  const { workspaceId, expenseId } = await params;
  return prisma.$transaction(async (tx) => {
    const [expense] = await tx.expense.updateManyAndReturn({
      where: { id: expenseId, businessId: workspaceId, voidedAt: null, business: workspaceAccess(actor.userId, "manage") },
      data: { voidedAt: new Date(), voidedById: actor.userId, revision: { increment: 1 } },
    });
    if (!expense) return workspaceNotFound();
    await tx.expenseEvent.create({
      data: { expenseId, actorId: actor.userId, type: "VOIDED", before: expenseSnapshot(expense) },
    });
    return new Response(null, { status: 204 });
  });
}
