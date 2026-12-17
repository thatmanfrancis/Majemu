import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireVerifiedUser, workspaceAccess, workspaceNotFound } from "@/lib/workspaces";
import { bankTransferDetailsSchema } from "@/validations/bank-transfer";

export const runtime = "nodejs";

type WorkspaceContext = { params: Promise<{ workspaceId: string }> };

export async function GET(_request: Request, { params }: WorkspaceContext) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const { workspaceId } = await params;
  const workspace = await prisma.business.findFirst({
    where: { id: workspaceId, ...workspaceAccess(actor.userId, "owner") },
    select: { bankTransferDetails: true, monoAccountId: true, monoPendingAccountId: true },
  });
  return workspace ? Response.json({ bankTransferDetails: workspace.bankTransferDetails, connected: !!workspace.monoAccountId, pending: !!workspace.monoPendingAccountId }) : workspaceNotFound();
}

export async function PUT(request: Request, { params }: WorkspaceContext) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const body = await request.json().catch(() => undefined);
  if (body === undefined) return Response.json({ message: "Send a valid JSON body." }, { status: 400 });
  const result = bankTransferDetailsSchema.nullable().safeParse(body);
  if (!result.success) return Response.json({ errors: z.flattenError(result.error) }, { status: 422 });

  const { workspaceId } = await params;
  // Only the owner can choose where new invoices ask clients to send money.
  const [workspace] = await prisma.business.updateManyAndReturn({
    where: { id: workspaceId, ...workspaceAccess(actor.userId, "owner") },
    data: { bankTransferDetails: result.data ?? Prisma.DbNull, monoAccountId: null, monoPendingAccountId: null },
    select: { bankTransferDetails: true },
  });
  return workspace ? Response.json(workspace) : workspaceNotFound();
}
