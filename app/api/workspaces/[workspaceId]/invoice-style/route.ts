import { Prisma } from "@prisma/client";
import { z } from "zod";
import { resolveInvoiceStyle } from "@/lib/invoices";
import { prisma } from "@/lib/prisma";
import { requireVerifiedUser, workspaceAccess, workspaceNotFound } from "@/lib/workspaces";
import { invoiceStyleSchema } from "@/validations/invoices";

export const runtime = "nodejs";

type WorkspaceContext = { params: Promise<{ workspaceId: string }> };

export async function GET(_request: Request, { params }: WorkspaceContext) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const { workspaceId } = await params;
  const workspace = await prisma.business.findFirst({
    where: { id: workspaceId, ...workspaceAccess(actor.userId, "read") },
    select: { invoiceStyle: true, logoUrl: true },
  });

  return workspace
    ? Response.json({ style: workspace.invoiceStyle, effectiveStyle: resolveInvoiceStyle(workspace.logoUrl, workspace.invoiceStyle) })
    : workspaceNotFound();
}

export async function PUT(request: Request, { params }: WorkspaceContext) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const body = await request.json().catch(() => undefined);
  if (body === undefined) return Response.json({ message: "Send a valid JSON body." }, { status: 400 });
  const result = invoiceStyleSchema.nullable().safeParse(body);
  if (!result.success) return Response.json({ errors: z.flattenError(result.error) }, { status: 422 });

  const { workspaceId } = await params;
  const [workspace] = await prisma.business.updateManyAndReturn({
    where: { id: workspaceId, ...workspaceAccess(actor.userId, "manage") },
    data: { invoiceStyle: result.data ?? Prisma.DbNull },
    select: { invoiceStyle: true, logoUrl: true },
  });

  return workspace
    ? Response.json({ style: workspace.invoiceStyle, effectiveStyle: resolveInvoiceStyle(workspace.logoUrl, workspace.invoiceStyle) })
    : workspaceNotFound();
}
