import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { lagosToday } from "@/lib/recurring-invoices";
import { requireVerifiedUser, workspaceAccess, workspaceNotFound } from "@/lib/workspaces";
import { recurringInvoiceSchema } from "@/validations/invoice-jobs";

export const runtime = "nodejs";

type WorkspaceContext = { params: Promise<{ workspaceId: string }> };

export async function GET(_request: Request, { params }: WorkspaceContext) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;
  const { workspaceId } = await params;
  const workspace = await prisma.business.findFirst({
    where: { id: workspaceId, ...workspaceAccess(actor.userId, "read") },
    select: { id: true },
  });
  if (!workspace) return workspaceNotFound();
  const schedules = await prisma.recurringInvoice.findMany({ where: { businessId: workspaceId }, orderBy: { nextIssueDate: "asc" } });
  return Response.json({ schedules });
}

export async function POST(request: Request, { params }: WorkspaceContext) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;
  const body = await request.json().catch(() => undefined);
  if (body === undefined) return Response.json({ message: "Send a valid JSON body." }, { status: 400 });
  const result = recurringInvoiceSchema.safeParse(body);
  if (!result.success) return Response.json({ errors: z.flattenError(result.error) }, { status: 422 });

  const { workspaceId } = await params;
  const nextIssueDate = new Date(result.data.nextIssueDate);
  if (nextIssueDate < lagosToday(new Date())) return Response.json({ message: "Choose today or a later issue date." }, { status: 422 });

  try {
    return await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Invoice" WHERE id = ${result.data.templateId} AND "businessId" = ${workspaceId} FOR UPDATE`;
      const template = await tx.invoice.findFirst({
        where: { id: result.data.templateId, businessId: workspaceId, type: "INVOICE", status: "DRAFT", business: workspaceAccess(actor.userId, "manage") },
        select: { id: true, client: { select: { email: true } } },
      });
      if (!template) return workspaceNotFound();
      if (!template.client.email) return Response.json({ message: "The template client needs an email address." }, { status: 422 });

      const schedule = await tx.recurringInvoice.create({ data: {
        businessId: workspaceId, templateId: template.id, nextIssueDate, anchorDay: nextIssueDate.getUTCDate(),
      } });
      return Response.json({ schedule }, { status: 201 });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return Response.json({ message: "This draft already has a recurring schedule." }, { status: 409 });
    }
    throw error;
  }
}
