import { prisma } from "@/lib/prisma";
import { requireVerifiedUser, workspaceAccess, workspaceNotFound } from "@/lib/workspaces";

type Context = { params: Promise<{ workspaceId: string; expenseId: string }> };
export const runtime = "nodejs";

export async function GET(request: Request, { params }: Context) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;
  const { workspaceId, expenseId } = await params;
  const cursor = new URL(request.url).searchParams.get("cursor");
  if (cursor !== null && !/^[A-Za-z0-9_-]{1,128}$/.test(cursor)) {
    return Response.json({ message: "Invalid history cursor." }, { status: 422 });
  }
  const expense = await prisma.expense.findFirst({
    where: { id: expenseId, businessId: workspaceId, business: workspaceAccess(actor.userId, "manage") },
    select: { id: true },
  });
  if (!expense) return workspaceNotFound();

  const anchor = cursor ? await prisma.expenseEvent.findFirst({
    where: { expenseId, id: cursor }, select: { id: true, createdAt: true },
  }) : null;
  if (cursor && !anchor) return Response.json({ message: "Invalid history cursor." }, { status: 422 });
  const events = await prisma.expenseEvent.findMany({
    where: {
      expenseId,
      expense: { businessId: workspaceId, business: workspaceAccess(actor.userId, "manage") },
      OR: anchor ? [{ createdAt: { lt: anchor.createdAt } }, { createdAt: anchor.createdAt, id: { lt: anchor.id } }] : undefined,
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 51,
    select: { id: true, type: true, createdAt: true, actorId: true, actor: { select: { name: true } }, before: true, after: true },
  });
  const history = events.slice(0, 50);
  return Response.json({ history, nextCursor: events.length > 50 ? history.at(-1)?.id : null }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
