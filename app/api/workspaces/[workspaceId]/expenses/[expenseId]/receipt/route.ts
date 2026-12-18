import { readExpenseReceipt, receiptExtension } from "@/validations/expense-receipt";
import { prisma } from "@/lib/prisma";
import { requireVerifiedUser, workspaceAccess, workspaceNotFound } from "@/lib/workspaces";

type Context = { params: Promise<{ workspaceId: string; expenseId: string }> };
export const runtime = "nodejs";

export async function GET(_request: Request, { params }: Context) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;
  const { workspaceId, expenseId } = await params;
  const receipt = await prisma.expenseReceipt.findFirst({
    where: { expenseId, expense: { businessId: workspaceId, business: workspaceAccess(actor.userId, "manage") } },
  });
  if (!receipt) return workspaceNotFound();
  return new Response(receipt.bytes, { headers: {
    "Content-Type": receipt.contentType,
    "Content-Disposition": 'attachment; filename="expense-receipt.' + receiptExtension(receipt.contentType) + '"',
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, no-store",
  } });
}

export async function PUT(request: Request, { params }: Context) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;
  const { workspaceId, expenseId } = await params;
  const where = { id: expenseId, businessId: workspaceId, voidedAt: null, business: workspaceAccess(actor.userId, "manage") };
  if (!await prisma.expense.findFirst({ where, select: { id: true } })) return workspaceNotFound();
  const uploaded = await readExpenseReceipt(request);
  if (!uploaded.ok) return uploaded.response;

  return prisma.$transaction(async (tx) => {
    const updated = await tx.expense.updateMany({ where, data: { revision: { increment: 1 } } });
    if (!updated.count) return workspaceNotFound();
    const receipt = await tx.expenseReceipt.upsert({
      where: { expenseId },
      create: { expenseId, ...uploaded.data },
      update: uploaded.data,
      select: { contentType: true, size: true },
    });
    return Response.json({ receipt });
  });
}

export async function DELETE(_request: Request, { params }: Context) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;
  const { workspaceId, expenseId } = await params;

  return prisma.$transaction(async (tx) => {
    const updated = await tx.expense.updateMany({
      where: { id: expenseId, businessId: workspaceId, voidedAt: null, business: workspaceAccess(actor.userId, "manage") },
      data: { revision: { increment: 1 } },
    });
    if (!updated.count) return workspaceNotFound();
    await tx.expenseReceipt.deleteMany({ where: { expenseId } });
    return new Response(null, { status: 204 });
  });
}
