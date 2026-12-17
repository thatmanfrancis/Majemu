import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { nextMonthlyDate } from "@/lib/recurring-invoices";
import { requireVerifiedUser, workspaceAccess, workspaceNotFound } from "@/lib/workspaces";
import { recurringActionSchema } from "@/validations/invoice-jobs";

export const runtime = "nodejs";

export async function PATCH(request: Request, { params }: { params: Promise<{ workspaceId: string; scheduleId: string }> }) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;
  const body = await request.json().catch(() => undefined);
  if (body === undefined) return Response.json({ message: "Send a valid JSON body." }, { status: 400 });
  const result = recurringActionSchema.safeParse(body);
  if (!result.success) return Response.json({ errors: z.flattenError(result.error) }, { status: 422 });

  const { workspaceId, scheduleId } = await params;
  return prisma.$transaction(async (tx) => {
    const workspace = await tx.business.findFirst({ where: { id: workspaceId, ...workspaceAccess(actor.userId, "manage") }, select: { id: true } });
    if (!workspace) return workspaceNotFound();
    await tx.$queryRaw`SELECT id FROM "RecurringInvoice" WHERE id = ${scheduleId} AND "businessId" = ${workspaceId} FOR UPDATE`;
    const schedule = await tx.recurringInvoice.findUnique({ where: { businessId_id: { businessId: workspaceId, id: scheduleId } } });
    if (!schedule) return workspaceNotFound();
    if (schedule.endedAt) {
      return result.data.action === "END" ? Response.json({ schedule }) :
        Response.json({ message: "This schedule has ended." }, { status: 409 });
    }

    const action = result.data.action;
    const data = action === "END" ? { endedAt: new Date() } :
      action === "SKIP" ? { nextIssueDate: nextMonthlyDate(schedule.nextIssueDate, schedule.anchorDay) } :
      { paused: action === "PAUSE" };
    const updated = await tx.recurringInvoice.update({ where: { id: schedule.id }, data });
    return Response.json({ schedule: updated });
  });
}
