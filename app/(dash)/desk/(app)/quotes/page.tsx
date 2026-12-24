import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/dash/icons";
import { PageHead, Picture, Status } from "@/components/dash/kit";
import { listDocuments } from "@/lib/dash/data";
import { money, showDay } from "@/lib/dash/display";
import { openBusiness } from "@/lib/dash/session";

export const metadata: Metadata = { title: "Quotes" };
const create = "/desk/invoices/new?type=quote";

export default async function QuotesPage() {
  const { business, canManage } = await openBusiness();
  const quotes = await listDocuments(business.id, "QUOTE");
  return (
    <>
      <PageHead title="Quotes" lead="Agree on the price before you start.">
        {canManage && (
          <Link className="button" href={create}>
            <Icon name="plus" />
            New quote
          </Link>
        )}
      </PageHead>
      {quotes.length ? (
        <table>
          <thead>
            <tr>
              <th scope="col" style={{ width: "42%" }}>
                Client
              </th>
              <th scope="col" style={{ width: "18%" }}>
                Status
              </th>
              <th scope="col" style={{ width: "16%" }}>
                Date
              </th>
              <th scope="col" className="end" style={{ width: "24%" }}>
                Amount
              </th>
            </tr>
          </thead>
          <tbody>
            {quotes.map((quote) => (
              <tr key={quote.id}>
                <th scope="row">
                  <Link href={`/desk/invoices/${quote.id}`}>
                    <b>{quote.client}</b>
                    <small>{quote.number}</small>
                  </Link>
                </th>
                <td>
                  <Status status={quote.status} />
                  {quote.status === "SENT" && quote.opened && <small>Opened</small>}
                </td>
                <td className="skip">{showDay(quote.date)}</td>
                <td className="end">{money(quote.total, quote.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <section className="hero empty black">
          <Picture name="pen" />
          <p className="big">Agree first. Work after.</p>
          <div className="stack">
            <p style={{ maxWidth: "36ch" }}>Send a price your client can say yes to, then turn it into an invoice in one tap.</p>
            {canManage && (
              <Link className="light" href={create}>
                New quote
              </Link>
            )}
          </div>
        </section>
      )}
    </>
  );
}
