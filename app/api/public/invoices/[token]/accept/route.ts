import { after } from "next/server";
import { sendQueuedInvoiceEmails } from "@/lib/invoice-notifications";
import { acceptQuote } from "@/lib/invoice-sharing";
import { publicInvoiceTokenSchema } from "@/validations/issued-invoices";

export const runtime = "nodejs";

/** The client says yes to the price on a quote. */
export async function POST(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { status, ...result } = publicInvoiceTokenSchema.safeParse(token).success
    ? await acceptQuote(token)
    : { status: 404, message: "Quote not found." };
  // Tell the owner now instead of waiting for the next scheduled run.
  if (status === 201) after(() => sendQueuedInvoiceEmails(new Date()).catch((error) => console.error("Quote email", error)));
  return Response.json(result, { status, headers: { "Cache-Control": "private, no-store" } });
}
