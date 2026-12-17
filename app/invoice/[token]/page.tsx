import { notFound } from "next/navigation";
import Link from "next/link";
import { PrintButton } from "@/components/print-button";
import { TransferForm } from "@/components/transfer-form";
import { formatMinorUnits } from "@/lib/format-money";
import { getSharedInvoice } from "@/lib/invoice-sharing";
import { publicInvoiceTokenSchema } from "@/validations/issued-invoices";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function InvoicePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invoice = publicInvoiceTokenSchema.safeParse(token).success ? await getSharedInvoice(token) : null;
  if (!invoice) notFound();

  const money = (amount: string) => formatMinorUnits(amount, invoice.currency);
  const next = invoice.installments.find((installment) => BigInt(installment.balance) > 0n);
  const nextAmount = next && (!next.requiresRelease || next.releasedAt) ? next.balance : null;

  return <main>
    <h1>{invoice.type === "QUOTE" ? "Quote" : "Invoice"} {invoice.number}</h1>
    <PrintButton />
    <p>From {invoice.seller.name} to {invoice.client.name}</p>
    <p>Issued {invoice.issueDate}{invoice.dueDate && ` · Due ${invoice.dueDate}`}</p>
    {invoice.message && <p>{invoice.message}</p>}
    {invoice.messageHistory.length > 0 && <details><summary>Edited message</summary><ol>
      {invoice.messageHistory.map((entry) => <li key={entry.revision}>{entry.previousMessage || "No message"} ({entry.editedAt.toISOString().slice(0, 10)})</li>)}
    </ol></details>}
    <section aria-labelledby="invoice-items">
      <h2 id="invoice-items">Invoice details</h2>
      <div className="table-scroll"><table><thead><tr><th scope="col">Item</th><th scope="col">Qty</th><th scope="col">Amount</th></tr></thead>
        <tbody>{invoice.items.map((item, index) => <tr key={index}><td>{item.description}</td><td>{item.quantity}</td><td>{money(item.lineTotal)}</td></tr>)}</tbody>
      </table></div>
      <dl><dt>Subtotal</dt><dd>{money(invoice.subtotal)}</dd>{BigInt(invoice.discount) > 0n && <><dt>Discount</dt><dd>−{money(invoice.discount)}</dd></>}<dt>VAT</dt><dd>{money(invoice.vatAmount)}</dd>
        <dt>Total</dt><dd>{money(invoice.total)}</dd><dt>Paid</dt><dd>{money(invoice.amountPaid)}</dd><dt>Balance</dt><dd>{money(invoice.balance)}</dd></dl>
      {invoice.terms && <><h3>Terms</h3><p>{invoice.terms}</p></>}
    </section>
    {invoice.installments.length > 0 && <section><h2>Installments</h2><ul>{invoice.installments.map((row) =>
      <li key={row.position}>{row.title} · {money(row.amount)} · {money(row.balance)} remaining
        {row.requiresRelease && !row.releasedAt && BigInt(row.balance) > 0n && " · awaiting release"}</li>)}</ul></section>}
    <TransferForm token={token} currency={invoice.currency} nextAmount={nextAmount} balance={invoice.balance}
      payable={invoice.type === "INVOICE" && BigInt(invoice.balance) > 0n} />
    {invoice.payments.length > 0 && <section><h2>Payment history</h2><ul>{invoice.payments.map((payment, index) =>
      <li key={payment.receiptPath ?? index}>{money(payment.amount)} · {payment.method.toLowerCase()} · {payment.paidAt?.toISOString().slice(0, 10)}
        {payment.receiptPath && <> · <Link href={payment.receiptPath.replace("/api/public/invoices/", "/invoice/")}>Receipt</Link></>}
      </li>)}</ul></section>}
  </main>;
}
