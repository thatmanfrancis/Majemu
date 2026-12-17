import { z } from "zod";
import { beginBankTransfer } from "@/lib/payments";
import { publicInvoiceTokenSchema } from "@/validations/issued-invoices";
import { checkoutSchema } from "@/validations/payments";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!publicInvoiceTokenSchema.safeParse(token).success) {
    return Response.json({ message: "Invoice not found." }, { status: 404 });
  }

  const body = await request.json().catch(() => undefined);
  if (body === undefined) return Response.json({ message: "Send a valid JSON body." }, { status: 400 });
  const result = checkoutSchema.safeParse(body);
  if (!result.success) return Response.json({ errors: z.flattenError(result.error) }, { status: 422 });

  const { status, ...checkout } = await beginBankTransfer(token, result.data.scope);
  return Response.json(checkout, { status, headers: { "Cache-Control": "private, no-store" } });
}
