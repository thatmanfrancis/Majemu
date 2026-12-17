import { z } from "zod";
import { checkReportedBankTransfer } from "@/lib/bank-verification";
import { reportBankTransfer } from "@/lib/payments";
import { transferReportSchema } from "@/validations/bank-transfer";
import { publicInvoiceTokenSchema } from "@/validations/issued-invoices";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  if (!publicInvoiceTokenSchema.safeParse(token).success)
    return new Response(null, { status: 404 });
  const body = await request.json().catch(() => undefined);
  if (body === undefined)
    return Response.json(
      { message: "Send a valid JSON body." },
      { status: 400 },
    );
  const result = transferReportSchema.safeParse(body);
  if (!result.success)
    return Response.json(
      { errors: z.flattenError(result.error) },
      { status: 422 },
    );

  let resultState = await reportBankTransfer(
    token,
    result.data.reference,
  );
  if (resultState.status === 202 && result.data.check) {
    await checkReportedBankTransfer(token, result.data.reference);
    resultState = await reportBankTransfer(token, result.data.reference);
  }
  const { status, ...transfer } = resultState;
  return Response.json(transfer, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}
