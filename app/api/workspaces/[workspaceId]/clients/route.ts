import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireVerifiedUser, workspaceAccess, workspaceNotFound } from "@/lib/workspaces";
import { clientSchema } from "@/validations/catalog";

export const runtime = "nodejs";

type WorkspaceContext = { params: Promise<{ workspaceId: string }> };

export async function GET(_request: Request, { params }: WorkspaceContext) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const { workspaceId } = await params;
  const workspace = await prisma.business.findFirst({
    where: { id: workspaceId, ...workspaceAccess(actor.userId, "read") },
    select: { clients: { orderBy: [{ name: "asc" }, { id: "asc" }] } },
  });
  if (!workspace) return workspaceNotFound();

  const { clients } = workspace;
  return Response.json({ clients: clients });
}

export async function POST(request: Request, { params }: WorkspaceContext) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const body = await request.json().catch(() => undefined);
  if (body === undefined) return Response.json({ message: "Send a valid JSON body." }, { status: 400 });
  const result = clientSchema.safeParse(body);
  if (!result.success) return Response.json({ errors: z.flattenError(result.error) }, { status: 422 });

  const { workspaceId } = await params;
  const workspace = await prisma.business.findFirst({
    where: { id: workspaceId, ...workspaceAccess(actor.userId, "manage") },
    select: { id: true },
  });
  if (!workspace) return workspaceNotFound();

  const client = await prisma.client.create({ data: { ...result.data, businessId: workspaceId } });
  return Response.json({ client: client }, { status: 201 });
}
