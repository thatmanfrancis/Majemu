import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache, type CSSProperties } from "react";
import { AcceptQuote } from "@/components/accept-quote";
import { ClientHead, SentWith } from "@/components/client-head";
import { Icon } from "@/components/dash/icons";
import { InvoiceOpen } from "@/components/invoice-open";
import { TransferForm } from "@/components/transfer-form";
import { brandColours } from "@/lib/brand";
import { methods, money, showDay, showMoment, today } from "@/lib/dash/display";
import { getSharedInvoice } from "@/lib/invoice-sharing";
import { publicInvoiceTokenSchema } from "@/validations/issued-invoices";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ token: string }> };
const load = cache(async (token: string) => (publicInvoiceTokenSchema.safeParse(token).success ? getSharedInvoice(token) : null));

// Browsers also use the title as the name of the saved PDF.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const invoice = await load((await params).token);
  return { title: invoice ? `${invoice.type === "QUOTE" ? "Quote" : "Invoice"} ${invoice.number} from ${invoice.seller.name}` : "Majemu" };
}

export default async function InvoicePage({ params }: Props) {
  const { token } = await params;
  const invoice = await load(token);
  if (!invoice) notFound();

  const { seller, client, style, installments, payments } = invoice;
  const show = (amount: string) => money(amount, invoice.currency);
  const quote = invoice.type === "QUOTE";
  const paid = !quote && BigInt(invoice.balance) <= 0n;
  const next = installments.find(({ balance }) => BigInt(balance) > 0n);
  const held = Boolean(next?.requiresRelease && !next.releasedAt);
  // A part without its own date is due with the rest of the invoice.
  const due = held ? null : (next?.dueDate ?? invoice.dueDate);
  const past = (date: string | null) => Boolean(date && date < today());
  const ended = quote && !invoice.acceptedAt && past(invoice.dueDate);
  const nextAmount = held ? null : (next?.balance ?? invoice.balance);
  const receiptLink = (path: string | null) => path?.replace("/api/public/invoices/", "/invoice/");
  const waiting = invoice.reported.map(show).join(" and ");

  const [heading, amount, line] = quote
    ? invoice.acceptedAt
      ? ["You said yes to", invoice.total, `On ${showMoment(invoice.acceptedAt, true)}. ${seller.name} will send you the invoice next.`]
      : ended
        ? ["The price was", invoice.total, `It ended on ${showDay(invoice.dueDate!, true)}. Ask ${seller.name} for a new one.`]
        : ["The price", invoice.total, invoice.dueDate && `Good until ${showDay(invoice.dueDate, true)}`]
    : paid
      ? ["Paid in full", invoice.total, "Nothing left to pay. Thank you."]
      : held
        ? ["Left to pay", invoice.balance, `Nothing is due yet. ${seller.name} will open the next part when it’s ready.`]
        : ["To pay now", nextAmount!, due && (past(due) ? `This was due on ${showDay(due, true)}` : `Due ${showDay(due, true)}`)];

  const bars = installments.length
    ? installments.map((part) => ({ done: part.amountPaid, left: part.balance }))
    : [{ done: invoice.amountPaid, left: invoice.balance }];
  const extras = [
    ["Subtotal", invoice.subtotal, ""],
    ["Discount", invoice.discount, "−"],
    ["Tax", invoice.vatAmount, ""],
  ].filter(([, value]) => value !== "0");

  return (
    <div className={style.layout.toLowerCase()} style={brandColours(style.brandColor)}>
      <InvoiceOpen token={token} />
      <ClientHead seller={seller.name} logoUrl={style.logoUrl}>
        {quote ? "Quote" : "Invoice"} {invoice.number}
      </ClientHead>
      <main>
        <section className="pay">
          <h1>
            {heading} <strong style={{ "--letters": show(amount).length } as CSSProperties}>{show(amount)}</strong>
          </h1>
          {line && <p>{line}</p>}
          {!quote && (installments.length > 0 || (!paid && invoice.amountPaid !== "0")) && (
            <div className="bar" role="img" aria-label={`${show(invoice.amountPaid)} of ${show(invoice.total)} paid`}>
              {bars.flatMap(({ done, left }, index) => [
                done !== "0" && <i key={`${index}-done`} className="done" style={{ flex: Number(done) }} />,
                left !== "0" && <i key={`${index}-left`} style={{ flex: Number(left) }} />,
              ])}
            </div>
          )}
          {installments.length > 0 && (
            <ul>
              {installments.map((part) => (
                <li key={part.position}>
                  <span>
                    <b>{part.title}</b>
                    <small>{partState(part, quote, show)}</small>
                  </span>
                  <b className="number">{show(part.amount)}</b>
                </li>
              ))}
            </ul>
          )}
          {!quote && !paid && !invoice.closed && waiting && (
            <p className="told">
              You said you sent {waiting}. {seller.name} is checking.
            </p>
          )}
          {!quote && !paid && !invoice.closed && invoice.missing && (
            <p className="told">
              {seller.name} looked and hasn’t received your {show(invoice.missing)} yet. Check your bank app. Once it’s sent, tell them again here.
            </p>
          )}
          {!quote &&
            !paid &&
            (invoice.canTransfer ? (
              <TransferForm
                token={token}
                seller={seller.name}
                nextAmount={nextAmount}
                balance={invoice.balance}
                reported={invoice.reported}
                emailsReceipts={invoice.emailsReceipts}
                receipt={receiptLink(payments.at(-1)?.receiptPath ?? null)}
              />
            ) : (
              <p className="told">
                {invoice.closed && `${seller.name} no longer uses Majemu. `}Ask {invoice.closed ? "them" : seller.name} how they would like to be paid.
              </p>
            ))}
          {quote && !ended && !invoice.closed && <AcceptQuote token={token} seller={seller.name} price={show(invoice.total)} accepted={Boolean(invoice.acceptedAt)} />}
        </section>

        <div className="rest">
          {(invoice.message || invoice.messageHistory.length > 0) && (
            <section className="message">
              {invoice.message && <p>“{invoice.message}”</p>}
              {invoice.messageHistory.length > 0 && (
                <details>
                  <summary>Changed on {showMoment(invoice.messageHistory.at(-1)!.editedAt, true)}</summary>
                  <ul>
                    {invoice.messageHistory.map(({ revision, previousMessage, editedAt }) => (
                      <li key={revision}>
                        Until {showMoment(editedAt, true)}: {previousMessage ? `“${previousMessage}”` : "no message"}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </section>
          )}

          <section className="sheet" aria-label={quote ? "Quote" : "Invoice"}>
            <div className="people">
              <div>
                <small>For</small>
                <b>{client.name}</b>
                {client.address && <small>{client.address}</small>}
              </div>
              <div>
                <small>From</small>
                <b>{seller.name}</b>
                {seller.address && <small>{seller.address}</small>}
                {seller.taxId && <small>TIN {seller.taxId}</small>}
              </div>
              <div>
                <small>{quote ? "Quoted" : "Dated"}</small>
                <b>{showDay(invoice.issueDate, true)}</b>
                {invoice.dueDate && (
                  <small>
                    {quote ? "Good until" : "Due"} {showDay(invoice.dueDate, true)}
                  </small>
                )}
              </div>
            </div>
            <ul>
              {invoice.items.map((item) => (
                <li key={item.position}>
                  <span>
                    <b>{item.description}</b>
                    <small>
                      {item.quantity} × {show(item.unitPrice)}
                    </small>
                  </span>
                  <b className="number">{show(item.lineTotal)}</b>
                </li>
              ))}
            </ul>
            {extras.length > 1 && (
              <ul className="sums">
                {extras.map(([name, value, sign]) => (
                  <li key={name}>
                    {name}
                    <span className="number">
                      {sign}
                      {show(value)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p className="total">
              <b>Total</b>
              <strong>{show(invoice.total)}</strong>
            </p>
            {invoice.terms && <p className="terms">{invoice.terms}</p>}
          </section>

          {payments.length > 0 && (
            <section>
              <h2>What you’ve paid</h2>
              <ul className="paid">
                {payments.map((payment, index) => (
                  <li key={payment.receiptPath ?? index}>
                    <Icon name="check" size={21} />
                    <span>
                      <b>{show(payment.amount)}</b>
                      <small>
                        {methods[payment.method]}
                        {payment.paidAt && `, ${showMoment(payment.paidAt, true)}`}
                        {payment.refunded !== "0" && `. ${show(payment.refunded)} was sent back to you`}
                      </small>
                    </span>
                    {payment.receiptPath && <Link href={receiptLink(payment.receiptPath)!}>Receipt</Link>}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <SentWith />
        </div>
      </main>
    </div>
  );
}

type Part = { amount: string; balance: string; dueDate: string | null; requiresRelease: boolean; releasedAt: Date | null };
function partState({ amount, balance, dueDate, requiresRelease, releasedAt }: Part, quote: boolean, show: (amount: string) => string) {
  if (!quote && balance === "0") return "Paid";
  if (!quote && balance !== amount) return `${show(balance)} left`;
  if (requiresRelease && !releasedAt) return "Later, when it’s ready";
  return dueDate ? `Due ${showDay(dueDate, true)}` : "No due date";
}
