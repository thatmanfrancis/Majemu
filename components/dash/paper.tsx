import type { CSSProperties } from "react";
import { initials, money, showDay } from "@/lib/dash/display";

export type PaperStyle = { layout?: "CLASSIC" | "MODERN" | "MINIMAL"; brandColor?: string; logoUrl?: string | null };
type PaperInvoice = {
  type: string;
  number: string;
  issueDate?: string;
  dueDate?: string | null;
  currency: string;
  seller: { name: string; address?: string | null };
  client?: { name: string; address?: string | null };
  items: { description: string; quantity: string; unitPrice: string; lineTotal: string }[];
  subtotal: string;
  discount: string;
  vatAmount: string;
  total: string;
  message?: string | null;
  terms?: string | null;
};

/** An invoice as a sheet of paper, in the layout and colour the business chose. */
export function Paper({ invoice, style, payable }: { invoice: PaperInvoice; style: PaperStyle; payable?: boolean }) {
  const show = (amount: string) => money(amount, invoice.currency);
  return (
    <article
      className={`paper ${(style.layout ?? "CLASSIC").toLowerCase()}`}
      aria-label="Preview"
      style={{ "--brand": style.brandColor ?? "#050505" } as CSSProperties}
    >
      <header>
        {style.logoUrl ? (
          // The logo can be on any website, so it can't go through the image optimizer.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={style.logoUrl} alt={invoice.seller.name} referrerPolicy="no-referrer" />
        ) : (
          <span className="initials">{initials(invoice.seller.name)}</span>
        )}
        <div>
          <b>{invoice.type === "QUOTE" ? "Quote" : "Invoice"}</b>
          <small>{invoice.number}</small>
        </div>
      </header>
      <div>
        <div className="fields">
          <div>
            <small>From</small>
            <b>{invoice.seller.name}</b>
            <small>{invoice.seller.address}</small>
          </div>
          {invoice.client && (
            <div>
              <small>To</small>
              <b>{invoice.client.name}</b>
              <small>{invoice.client.address}</small>
            </div>
          )}
        </div>
        {(invoice.issueDate || invoice.dueDate) && (
          <small>
            {invoice.issueDate && showDay(invoice.issueDate, true)}
            {invoice.dueDate && `, ${invoice.type === "QUOTE" ? "good until" : "due"} ${showDay(invoice.dueDate, true)}`}
          </small>
        )}
        <ul className="list rule">
          {invoice.items.map((item, index) => (
            <li key={index}>
              <span>
                <b>{item.description}</b>
                <small>
                  {item.quantity} × {show(item.unitPrice)}
                </small>
              </span>
              <span className="number">{show(item.lineTotal)}</span>
            </li>
          ))}
        </ul>
        {(invoice.discount !== "0" || invoice.vatAmount !== "0") && (
          <ul className="list tight rule">
            <li>
              Subtotal <span className="number">{show(invoice.subtotal)}</span>
            </li>
            {invoice.discount !== "0" && (
              <li>
                Discount <span className="number">−{show(invoice.discount)}</span>
              </li>
            )}
            {invoice.vatAmount !== "0" && (
              <li>
                Tax <span className="number">{show(invoice.vatAmount)}</span>
              </li>
            )}
          </ul>
        )}
        <div className="apart">
          <b>Total</b>
          <span className="big total">{show(invoice.total)}</span>
        </div>
        {invoice.message && <small>“{invoice.message}”</small>}
        {invoice.terms && <small>{invoice.terms}</small>}
        {payable && <span className="pay">Pay invoice</span>}
      </div>
    </article>
  );
}

/** For showing a look before there is an invoice. */
export const sampleInvoice = (seller: PaperInvoice["seller"]): PaperInvoice => ({
  type: "INVOICE",
  number: "MJM-INV-000001",
  currency: "NGN",
  seller,
  client: { name: "Zuma Homes", address: "Lekki, Lagos" },
  items: [
    { description: "Shop page design", quantity: "1", unitPrice: "20000000", lineTotal: "20000000" },
    { description: "Product photos", quantity: "20", unitPrice: "500000", lineTotal: "10000000" },
  ],
  subtotal: "30000000",
  discount: "0",
  vatAmount: "2250000",
  total: "32250000",
});
