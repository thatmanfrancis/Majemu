import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ClientHead, SentWith } from "@/components/client-head";
import { Mark } from "@/components/client-sheet";
import { Icon } from "@/components/dash/icons";
import { brandColours } from "@/lib/brand";
import { methods, money, showMoment } from "@/lib/dash/display";
import { getPublicReceipt } from "@/lib/payment-receipts";
import { publicInvoiceTokenSchema } from "@/validations/issued-invoices";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ token: string; receiptId: string }> };
const load = cache(async (token: string, receiptId: string) =>
  publicInvoiceTokenSchema.safeParse(token).success ? getPublicReceipt(token, receiptId) : null,
);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token, receiptId } = await params;
  const receipt = await load(token, receiptId);
  return { title: receipt ? `Receipt for ${receipt.invoice.number} from ${receipt.invoice.seller.name}` : "Majemu" };
}

export default async function ReceiptPage({ params }: Props) {
  const { token, receiptId } = await params;
  const receipt = await load(token, receiptId);
  if (!receipt) notFound();

  const { invoice, payment } = receipt;
  const show = (amount: string) => money(amount, payment.currency);
  const parts = payment.allocations.map(({ title }) => title).join(", ");
  return (
    <div style={brandColours(invoice.style.brandColor)}>
      <ClientHead seller={invoice.seller.name} logoUrl={invoice.style.logoUrl}>
        Receipt for {invoice.number}
      </ClientHead>
      <main className="receipt">
        <Link className="back" href={`/invoice/${token}`}>
          <Icon name="back" />
          Back to the invoice
        </Link>
        <section className="sheet">
          <Mark />
          <h1>
            {invoice.seller.name} received <strong>{show(payment.amount)}</strong>
          </h1>
          <p>On {showMoment(payment.paidAt ?? receipt.issuedAt, true)}</p>
          <dl>
            <div>
              <dt>From</dt>
              <dd>{invoice.client.name}</dd>
            </div>
            <div>
              <dt>For</dt>
              <dd>
                {parts && `${parts}, `}
                {invoice.number}
              </dd>
            </div>
            <div>
              <dt>How</dt>
              <dd>{methods[payment.method]}</dd>
            </div>
            <div>
              <dt>Left to pay after this</dt>
              <dd>{show(receipt.balanceAfter)}</dd>
            </div>
            {payment.refunds.map(({ amount, completedAt }, index) => (
              <div key={index}>
                <dt>Sent back to you{completedAt && ` on ${showMoment(completedAt, true)}`}</dt>
                <dd>{show(amount)}</dd>
              </div>
            ))}
          </dl>
          {receipt.terms && <p className="terms">{receipt.terms}</p>}
        </section>
        <SentWith />
      </main>
    </div>
  );
}
