import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  requireVerifiedUser,
  workspaceAccess,
  workspaceNotFound,
} from "@/lib/workspaces";
import { updateClientSchema } from "@/validations/catalog";

export const runtime = "nodejs";

type ResourceContext = {
  params: Promise<{ workspaceId: string; clientId: string }>;
};

export async function GET(_request: Request, { params }: ResourceContext) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const { workspaceId, clientId } = await params;
  const client = await prisma.client.findFirst({
    where: {
      id: clientId,
      businessId: workspaceId,
      business: workspaceAccess(actor.userId, "read"),
    },
  });
  return client ? Response.json({ client: client }) : workspaceNotFound();
}

export async function PATCH(request: Request, { params }: ResourceContext) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const body = await request.json().catch(() => undefined);
  if (body === undefined)
    return Response.json(
      { message: "Send a valid JSON body." },
      { status: 400 },
    );
  const result = updateClientSchema.safeParse(body);
  if (!result.success)
    return Response.json(
      { errors: z.flattenError(result.error) },
      { status: 422 },
    );

  const { workspaceId, clientId } = await params;
  const [client] = await prisma.client.updateManyAndReturn({
    where: {
      id: clientId,
      businessId: workspaceId,
      business: workspaceAccess(actor.userId, "manage"),
    },
    data: {
      ...result.data,
      whatsappOptedInAt:
        result.data.whatsappNumber === undefined ? undefined : null,
    },
  });

  return client ? Response.json({ client: client }) : workspaceNotFound();
}

export async function DELETE(_request: Request, { params }: ResourceContext) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const { workspaceId, clientId } = await params;
  try {
    const deleted = await prisma.client.deleteMany({
      where: {
        id: clientId,
        businessId: workspaceId,
        business: workspaceAccess(actor.userId, "manage"),
      },
    });
    return deleted.count
      ? new Response(null, { status: 204 })
      : workspaceNotFound();
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2003"
    ) {
      return Response.json(
        { message: "This client is already used on an invoice or quote." },
        { status: 409 },
      );
    }
    throw error;
  }
}
