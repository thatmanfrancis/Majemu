import { z } from "zod";
import { editInvoiceMessage } from "@/lib/invoice-sharing";
import { requireVerifiedUser } from "@/lib/workspaces";
import { invoiceMessageSchema } from "@/validations/issued-invoices";

export const runtime = "nodejs";

export async function PATCH(request: Request, { params }: {
  params: Promise<{ workspaceId: string; invoiceId: string }>;
}) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const body = await request.json().catch(() => undefined);
  if (body === undefined) return Response.json({ message: "Send a valid JSON body." }, { status: 400 });
  const parsed = invoiceMessageSchema.safeParse(body);
  if (!parsed.success) return Response.json({ errors: z.flattenError(parsed.error) }, { status: 422 });

  const { workspaceId, invoiceId } = await params;
  const { status, ...result } = await editInvoiceMessage(workspaceId, invoiceId, actor.userId, parsed.data.message);
  return Response.json(result, { status });
}
