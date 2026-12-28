import { after } from "next/server";
import { z } from "zod";
import { emailInvoice, sendQueuedInvoiceEmails } from "@/lib/invoice-notifications";
import { requireVerifiedUser } from "@/lib/workspaces";
import { emailInvoiceSchema } from "@/validations/issued-invoices";

export const runtime = "nodejs";

/** Emails the client the link to a shared invoice or quote. */
export async function POST(request: Request, { params }: {
  params: Promise<{ workspaceId: string; invoiceId: string }>;
}) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const body = await request.json().catch(() => undefined);
  if (body === undefined) return Response.json({ message: "Send a valid JSON body." }, { status: 400 });
  const parsed = emailInvoiceSchema.safeParse(body);
  if (!parsed.success) return Response.json({ errors: z.flattenError(parsed.error) }, { status: 422 });

  const { workspaceId, invoiceId } = await params;
  const { status, ...result } = await emailInvoice(workspaceId, invoiceId, actor.userId, parsed.data.email);
  // Send it now instead of waiting for the next scheduled run, which still retries it if this fails.
  if (status === 202) after(() => sendQueuedInvoiceEmails(new Date()).catch((error) => console.error("Invoice email", error)));
  return Response.json(result, { status });
}
