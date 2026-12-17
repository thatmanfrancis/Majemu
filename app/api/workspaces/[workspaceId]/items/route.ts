import { z } from "zod";
import { serializeItem } from "@/lib/catalog";
import { prisma } from "@/lib/prisma";
import { requireVerifiedUser, workspaceAccess, workspaceNotFound } from "@/lib/workspaces";
import { itemSchema } from "@/validations/catalog";

export const runtime = "nodejs";

type WorkspaceContext = { params: Promise<{ workspaceId: string }> };

export async function GET(_request: Request, { params }: WorkspaceContext) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const { workspaceId } = await params;
  const workspace = await prisma.business.findFirst({
    where: { id: workspaceId, ...workspaceAccess(actor.userId, "read") },
    select: { items: { orderBy: [{ name: "asc" }, { id: "asc" }] } },
  });
  if (!workspace) return workspaceNotFound();

  const { items } = workspace;
  return Response.json({ items: items.map(serializeItem) });
}

export async function POST(request: Request, { params }: WorkspaceContext) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const body = await request.json().catch(() => undefined);
  if (body === undefined) return Response.json({ message: "Send a valid JSON body." }, { status: 400 });
  const result = itemSchema.safeParse(body);
  if (!result.success) return Response.json({ errors: z.flattenError(result.error) }, { status: 422 });

  const { workspaceId } = await params;
  const workspace = await prisma.business.findFirst({
    where: { id: workspaceId, ...workspaceAccess(actor.userId, "manage") },
    select: { id: true },
  });
  if (!workspace) return workspaceNotFound();

  const item = await prisma.item.create({ data: { ...result.data, businessId: workspaceId, unitPrice: BigInt(result.data.unitPrice) } });
  return Response.json({ item: serializeItem(item) }, { status: 201 });
}
