import { Prisma } from "@prisma/client";
import { z } from "zod";
import { serializeItem } from "@/lib/catalog";
import { prisma } from "@/lib/prisma";
import { requireVerifiedUser, workspaceAccess, workspaceNotFound } from "@/lib/workspaces";
import { updateItemSchema } from "@/validations/catalog";

export const runtime = "nodejs";

type ResourceContext = { params: Promise<{ workspaceId: string; itemId: string }> };

export async function GET(_request: Request, { params }: ResourceContext) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const { workspaceId, itemId } = await params;
  const item = await prisma.item.findFirst({
    where: { id: itemId, businessId: workspaceId, business: workspaceAccess(actor.userId, "read") },
  });
  return item ? Response.json({ item: serializeItem(item) }) : workspaceNotFound();
}

export async function PATCH(request: Request, { params }: ResourceContext) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const body = await request.json().catch(() => undefined);
  if (body === undefined) return Response.json({ message: "Send a valid JSON body." }, { status: 400 });
  const result = updateItemSchema.safeParse(body);
  if (!result.success) return Response.json({ errors: z.flattenError(result.error) }, { status: 422 });

  const { workspaceId, itemId } = await params;
  const [item] = await prisma.item.updateManyAndReturn({
    where: { id: itemId, businessId: workspaceId, business: workspaceAccess(actor.userId, "manage") },
    data: { ...result.data, unitPrice: result.data.unitPrice === undefined ? undefined : BigInt(result.data.unitPrice) },
  });

  return item ? Response.json({ item: serializeItem(item) }) : workspaceNotFound();
}

export async function DELETE(_request: Request, { params }: ResourceContext) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const { workspaceId, itemId } = await params;
  try {
    const deleted = await prisma.item.deleteMany({
      where: { id: itemId, businessId: workspaceId, business: workspaceAccess(actor.userId, "manage") },
    });
    return deleted.count ? new Response(null, { status: 204 }) : workspaceNotFound();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      return Response.json({ message: "This item is already used on an invoice or quote." }, { status: 409 });
    }
    throw error;
  }
}
