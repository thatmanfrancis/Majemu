import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/print-button";
import { formatMinorUnits } from "@/lib/format-money";
import { getPublicReceipt } from "@/lib/payment-receipts";
import { publicInvoiceTokenSchema } from "@/validations/issued-invoices";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function ReceiptPage({ params }: { params: Promise<{ token: string; receiptId: string }> }) {
  const { token, receiptId } = await params;
  const receipt = publicInvoiceTokenSchema.safeParse(token).success ? await getPublicReceipt(token, receiptId) : null;
  if (!receipt) notFound();

  return <main>
    <p><Link href={`/invoice/${token}`}>Back to invoice</Link></p>
    <h1>Receipt for invoice {receipt.invoice.number}</h1>
    <dl><dt>Seller</dt><dd>{receipt.invoice.seller.name}</dd><dt>Client</dt><dd>{receipt.invoice.client.name}</dd>
      <dt>Paid</dt><dd>{formatMinorUnits(receipt.payment.amount, receipt.payment.currency)}</dd>
      <dt>Method</dt><dd>{receipt.payment.method.toLowerCase()}</dd>
      <dt>Balance after payment</dt><dd>{formatMinorUnits(receipt.balanceAfter, receipt.payment.currency)}</dd>
    </dl>
    {receipt.terms && <><h2>Payment terms</h2><p>{receipt.terms}</p></>}
    <PrintButton />
  </main>;
}
