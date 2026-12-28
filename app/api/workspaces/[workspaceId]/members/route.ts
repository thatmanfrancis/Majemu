import { after } from "next/server";
import { z } from "zod";
import { sendQueuedInvoiceEmails } from "@/lib/invoice-notifications";
import { prisma } from "@/lib/prisma";
import { addToTeam } from "@/lib/team";
import { requireVerifiedUser, workspaceAccess, workspaceNotFound } from "@/lib/workspaces";
import { setWorkspaceMemberSchema } from "@/validations/workspaces";

export const runtime = "nodejs";

type WorkspaceContext = { params: Promise<{ workspaceId: string }> };

export async function GET(_request: Request, { params }: WorkspaceContext) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const { workspaceId } = await params;
  const workspace = await prisma.business.findFirst({
    where: { id: workspaceId, ...workspaceAccess(actor.userId, "manage") },
    select: {
      owner: { select: { id: true, name: true, email: true } },
      members: {
        select: { role: true, canRecordExpenses: true, user: { select: { id: true, name: true, email: true } } },
        orderBy: { userId: "asc" },
      },
    },
  });

  return workspace ? Response.json(workspace) : workspaceNotFound();
}

export async function PUT(request: Request, { params }: WorkspaceContext) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const body = await request.json().catch(() => undefined);
  if (body === undefined) return Response.json({ message: "Send a valid JSON body." }, { status: 400 });

  const result = setWorkspaceMemberSchema.safeParse(body);
  if (!result.success) {
    return Response.json({ errors: z.flattenError(result.error) }, { status: 422 });
  }

  const { workspaceId } = await params;
  const { status, ...answer } = await addToTeam(workspaceId, actor.userId, result.data);
  // Send it now instead of waiting for the next scheduled run, which still retries it if this fails.
  if (status === 202) after(() => sendQueuedInvoiceEmails(new Date()).catch((error) => console.error("Team invite email", error)));
  return Response.json(answer, { status });
}
