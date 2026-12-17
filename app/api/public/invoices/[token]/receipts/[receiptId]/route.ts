import { getPublicReceipt } from "@/lib/payment-receipts";
import { publicInvoiceTokenSchema } from "@/validations/issued-invoices";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ token: string; receiptId: string }> }) {
  const { token, receiptId } = await params;
  const receipt = publicInvoiceTokenSchema.safeParse(token).success && receiptId.length <= 128
    ? await getPublicReceipt(token, receiptId) : null;

  const headers = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" };
  return receipt
    ? Response.json({ receipt }, { headers })
    : Response.json({ message: "Receipt not found." }, { status: 404, headers });
}
