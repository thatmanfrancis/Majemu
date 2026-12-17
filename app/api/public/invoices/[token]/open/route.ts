import { recordInvoiceOpen } from "@/lib/invoice-sharing";
import { publicInvoiceTokenSchema } from "@/validations/issued-invoices";

export const runtime = "nodejs";

export async function POST(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const parsed = publicInvoiceTokenSchema.safeParse(token);
  const recorded = parsed.success && await recordInvoiceOpen(parsed.data);

  return new Response(null, {
    status: recorded ? 204 : 404,
    headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" },
  });
}
