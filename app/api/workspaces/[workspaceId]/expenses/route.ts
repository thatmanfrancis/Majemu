import { createHash } from "node:crypto";
import { z } from "zod";
import { expenseInvoiceExists, expenseRecordingAccess, expenseSnapshot, expenseValues, serializeExpense } from "@/lib/expenses";
import { prisma } from "@/lib/prisma";
import { requireVerifiedUser, workspaceAccess, workspaceNotFound } from "@/lib/workspaces";
import { expenseRequestKeySchema, expenseSchema } from "@/validations/expenses";

type Context = { params: Promise<{ workspaceId: string }> };
export const runtime = "nodejs";

export async function GET(request: Request, { params }: Context) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;
  const { workspaceId } = await params;
  const query = new URL(request.url).searchParams;
  const invoiceId = query.get("invoiceId") ?? undefined;
  const cursor = query.get("cursor") ?? undefined;
  const workspace = await prisma.business.findFirst({
    where: { id: workspaceId, ...workspaceAccess(actor.userId, "manage") },
    select: { id: true },
  });
  if (!workspace) return workspaceNotFound();

  const expenses = await prisma.expense.findMany({
    where: { businessId: workspaceId, voidedAt: null, invoiceId, id: cursor ? { lt: cursor } : undefined },
    orderBy: { id: "desc" }, take: 51,
  });
  const page = expenses.slice(0, 50);
  return Response.json({ expenses: page.map(serializeExpense), nextCursor: expenses.length > 50 ? page.at(-1)?.id : null });
}

export async function POST(request: Request, { params }: Context) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;
  const key = expenseRequestKeySchema.optional().safeParse(request.headers.get("Idempotency-Key") ?? undefined);
  if (!key.success) return Response.json({ message: "Invalid Idempotency-Key." }, { status: 422 });
  const parsed = expenseSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ errors: z.flattenError(parsed.error) }, { status: 422 });
  const { workspaceId } = await params;

  return prisma.$transaction(async (tx) => {
    const workspace = await tx.business.findFirst({
      where: { id: workspaceId, ...expenseRecordingAccess(actor.userId) },
      select: { currency: true },
    });
    if (!workspace) return workspaceNotFound();
    if (!await expenseInvoiceExists(tx, workspaceId, parsed.data.invoiceId)) {
      return Response.json({ message: "Choose an invoice from this workspace." }, { status: 422 });
    }
    const values = expenseValues(parsed.data);
    const data = { ...values, businessId: workspaceId, currency: workspace.currency, recordedById: actor.userId };
    if (key.data) {
      const requestKey = key.data;
      const requestHash = createHash("sha256")
        .update(JSON.stringify({ ...values, amount: values.amount.toString() }))
        .digest("hex");
      // The unique index arbitrates concurrent submissions from the same user.
      const { count } = await tx.expense.createMany({ data: { ...data, requestKey, requestHash }, skipDuplicates: true });
      const existing = await tx.expense.findUniqueOrThrow({
        where: { businessId_recordedById_requestKey: { businessId: workspaceId, recordedById: actor.userId, requestKey } },
        select: { id: true, requestHash: true },
      });
      if (existing.requestHash !== requestHash) {
        return Response.json({ message: "This Idempotency-Key was already used with different expense details." }, { status: 409 });
      }
      if (count) {
        await tx.expenseEvent.create({
          data: { expenseId: existing.id, actorId: actor.userId, type: "CREATED", after: expenseSnapshot(values) },
        });
      }
      return Response.json({ expense: { id: existing.id } }, { status: count ? 201 : 200 });
    }

    const expense = await tx.expense.create({
      data: {
        ...data,
        events: { create: { actorId: actor.userId, type: "CREATED", after: expenseSnapshot(values) } },
      },
      select: { id: true },
    });
    return Response.json({ expense }, { status: 201 });
  });
}
