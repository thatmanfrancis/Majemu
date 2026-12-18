import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireVerifiedUser, workspaceNotFound } from "@/lib/workspaces";
import { expensePermissionSchema } from "@/validations/expenses";

export const runtime = "nodejs";

export async function PUT(request: Request, { params }: { params: Promise<{ workspaceId: string; userId: string }> }) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;
  const parsed = expensePermissionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ errors: z.flattenError(parsed.error) }, { status: 422 });
  const { workspaceId, userId } = await params;
  const [member] = await prisma.businessMember.updateManyAndReturn({
    where: { businessId: workspaceId, userId, role: "STAFF", business: { ownerId: actor.userId } },
    data: parsed.data,
    select: { userId: true, canRecordExpenses: true },
  });
  return member ? Response.json({ member }) : workspaceNotFound();
}
