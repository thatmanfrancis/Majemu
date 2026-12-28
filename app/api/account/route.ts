import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireVerifiedUser } from "@/lib/workspaces";
import { accountSchema } from "@/validations/auth";

export const runtime = "nodejs";

export async function PATCH(request: Request) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const body = await request.json().catch(() => undefined);
  if (body === undefined) return Response.json({ message: "Send a valid JSON body." }, { status: 400 });
  const result = accountSchema.safeParse(body);
  if (!result.success) return Response.json({ errors: z.flattenError(result.error) }, { status: 422 });

  const account = await prisma.user.update({ where: { id: actor.userId }, data: result.data, select: { name: true } });
  return Response.json({ account });
}
