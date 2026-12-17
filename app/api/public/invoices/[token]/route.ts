import { getSharedInvoice } from "@/lib/invoice-sharing";
import { publicInvoiceTokenSchema } from "@/validations/issued-invoices";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const parsed = publicInvoiceTokenSchema.safeParse(token);
  const invoice = parsed.success ? await getSharedInvoice(parsed.data) : null;

  const headers = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" };
  return invoice
    ? Response.json({ invoice }, { headers })
    : Response.json({ message: "Invoice not found." }, { status: 404, headers });
}
