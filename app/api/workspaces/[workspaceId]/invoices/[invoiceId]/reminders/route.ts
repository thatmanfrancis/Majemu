import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireVerifiedUser, workspaceAccess, workspaceNotFound } from "@/lib/workspaces";
import { reminderSchema } from "@/validations/invoice-jobs";

export const runtime = "nodejs";

type Context = { params: Promise<{ workspaceId: string; invoiceId: string }> };

export async function GET(_request: Request, { params }: Context) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;
  const { workspaceId, invoiceId } = await params;
  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, businessId: workspaceId, business: workspaceAccess(actor.userId, "read") },
    select: { reminders: { orderBy: { scheduledAt: "asc" } } },
  });
  return invoice ? Response.json(invoice) : workspaceNotFound();
}

export async function POST(request: Request, { params }: Context) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;
  const body = await request.json().catch(() => undefined);
  if (body === undefined) return Response.json({ message: "Send a valid JSON body." }, { status: 400 });
  const result = reminderSchema.safeParse(body);
  if (!result.success) return Response.json({ errors: z.flattenError(result.error) }, { status: 422 });

  const { workspaceId, invoiceId } = await params;
  const scheduledAt = new Date(result.data.scheduledAt);
  if (scheduledAt <= new Date()) return Response.json({ message: "Schedule the reminder for a future time." }, { status: 422 });
  try {
    return await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Invoice" WHERE id = ${invoiceId} AND "businessId" = ${workspaceId} FOR UPDATE`;
      const invoice = await tx.invoice.findFirst({
        where: { id: invoiceId, businessId: workspaceId, business: workspaceAccess(actor.userId, "manage") },
        select: { status: true, type: true, balance: true, clientSnapshot: true },
      });
      if (!invoice) return workspaceNotFound();
      if (invoice.type !== "INVOICE" || !["SENT", "PART_PAID"].includes(invoice.status) || invoice.balance <= 0n) {
        return Response.json({ message: "Only outstanding published invoices can have reminders." }, { status: 409 });
      }

      const contact = invoice.clientSnapshot;
      const recipient = contact && typeof contact === "object" && !Array.isArray(contact) && typeof contact.email === "string" ? contact.email : null;
      if (!recipient) return Response.json({ message: "This invoice has no issued client email." }, { status: 422 });
      if (result.data.installmentId && !await tx.invoiceInstallment.findUnique({
        where: { invoiceId_id: { invoiceId, id: result.data.installmentId } }, select: { id: true },
      })) return Response.json({ message: "Installment not found." }, { status: 404 });

      const reminder = await tx.reminder.create({ data: {
        invoiceId, channel: "EMAIL", scheduledAt, recipient, installmentId: result.data.installmentId,
      } });
      return Response.json({ reminder }, { status: 201 });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return Response.json({ message: "An email reminder is already set for that time." }, { status: 409 });
    }
    throw error;
  }
}
