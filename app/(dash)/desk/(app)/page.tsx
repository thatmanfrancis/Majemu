import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { BigAmount, PageHead, Picture } from "@/components/dash/kit";
import { Split } from "@/components/dash/split";
import { getHome } from "@/lib/dash/data";
import { money, monthName, showDay, showMoment, showTime, today, count } from "@/lib/dash/display";
import { openBusiness } from "@/lib/dash/session";
import { currentFinancialMonth } from "@/lib/financial-overview";

export const metadata: Metadata = { title: "Home" };

export default async function Home() {
  const { user, business, canManage } = await openBusiness();
  if (!canManage) redirect("/desk/invoices");
  const { overview, transfers, late, drafts, reminders, monthly, events } = await getHome(business.id, user.id, currentFinancialMonth());
  const totals = overview?.totals.find(({ currency }) => currency === business.currency);
  const { currency } = business;

  const hour = new Date(Date.now() + 60 * 60_000).getUTCHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const needs = [
    ...transfers.map(({ id, invoiceId, client, amount, held }) => ({
      key: id,
      status: <span className="status">Transfer to check</span>,
      amount,
      text: held ? `We found this from ${client}. It may be one you’ve already recorded.` : `${client} says they’ve sent it. Look in your bank, then confirm.`,
      href: `/desk/invoices/${invoiceId}`,
      action: "Check it",
    })),
    ...late.map(({ id, client, amount, due, days }) => ({
      key: id,
      status: <span className="status late">{count(days, "day")} late</span>,
      amount,
      text: `${client} was due to pay on ${showDay(due, true)}.`,
      href: `/desk/invoices/${id}`,
      action: "Send a reminder",
    })),
    ...drafts.map(({ id, type, client, total }) => ({
      key: id,
      status: <span className="status draft">Draft</span>,
      amount: total,
      text: `Your ${type === "QUOTE" ? "quote" : "invoice"} for ${client.name} hasn’t been sent yet.`,
      href: `/desk/invoices/${id}`,
      action: "Finish it",
    })),
  ].slice(0, 6);
  const coming = [
    ...reminders.map(({ id, scheduledAt, installment, invoice }) => ({
      key: id,
      at: scheduledAt,
      when: showTime(scheduledAt),
      title: `Reminder to ${invoice.client.name}`,
      text: installment?.title ?? invoice.number,
    })),
    ...monthly.map(({ id, nextIssueDate, template }) => ({
      key: id,
      at: nextIssueDate,
      when: showDay(nextIssueDate),
      title: `Invoice to ${template.client.name}`,
      text: `Monthly, ${money(template.total, template.currency)}`,
    })),
  ]
    .sort((one, other) => one.at.getTime() - other.at.getTime())
    .slice(0, 4);
  const month = monthName(today());

  return (
    <>
      <PageHead
        title={`${greeting}, ${user.name.split(" ")[0]}.`}
        lead={needs.length ? `${count(needs.length, "thing needs", "things need")} you today.` : "Nothing needs you today."}
      />

      {totals && totals.outstandingInvoices !== "0" ? (
        <section className="hero black">
          <Picture name="coins" priority />
          <div>
            <p>Still to come from your clients</p>
            <BigAmount>{money(totals.outstandingInvoices, currency)}</BigAmount>
          </div>
          <div className="row">
            <Link className="light" href="/desk/invoices">
              See what’s owed
            </Link>
            <Link className="button" href="/desk/money">
              Open Money
            </Link>
          </div>
        </section>
      ) : (
        <section className="hero black">
          <Picture name="paper" priority />
          <p className="big">{events.length ? "You’re all paid up." : "Send your first one."}</p>
          <div className="row">
            <Link className="light" href="/desk/invoices/new">
              New invoice
            </Link>
            <Link className="button" href="/desk/clients?add=1">
              Add a client
            </Link>
          </div>
        </section>
      )}

      {needs.length > 0 && (
        <section className="stack">
          <h2>Needs you</h2>
          <div className="cards">
            {needs.map(({ key, status, amount, text, href, action }) => (
              <article className="card" key={key}>
                {status}
                <div>
                  <p className="big">{money(amount, currency)}</p>
                  <p>{text}</p>
                </div>
                <Link className="button little last" href={href}>
                  {action}
                </Link>
              </article>
            ))}
          </div>
        </section>
      )}

      <div className="beside">
        <section className="card black">
          <div>
            <h2>Majemu is on it</h2>
            <p style={{ marginTop: 8 }}>
              {coming.length
                ? "These go out on their own. You don’t have to do a thing."
                : "Reminders and monthly invoices show here before they go out. Nothing is lined up yet."}
            </p>
          </div>
          <ol className="list">
            {coming.map(({ key, title, text, when }) => (
              <Row key={key} title={title} text={text}>
                <span className="number">{when}</span>
              </Row>
            ))}
          </ol>
        </section>
        {totals && (
          <section className="card">
            <div className="apart">
              <h2>{month} so far</h2>
              <Link className="link" href="/desk/money">
                Details
              </Link>
            </div>
            <div>
              <p className="big">{money(totals.netCashFlow, currency)}</p>
              <small>Left after spending and refunds</small>
            </div>
            <Split totals={totals} listed />
          </section>
        )}
      </div>

      {events.length > 0 && (
        <section className="stack">
          <h2>What just happened</h2>
          <ul className="list">
            {events.map(({ id, type, createdAt, invoice, amount }) => {
              const what = invoice.type === "QUOTE" ? "quote" : "invoice";
              const who = invoice.client.name;
              const title = {
                CREATED: "",
                SENT: `You shared ${what === "quote" ? "a quote" : "an invoice"} with ${who}`,
                VIEWED: `${who} opened your ${what}`,
                PART_PAID: `${who} paid ${amount ? money(amount, invoice.currency) : "part of an invoice"}`,
                PAID: amount ? `${who} paid ${money(amount, invoice.currency)}` : `${who} paid in full`,
                REMINDER: `Reminder sent to ${who}`,
                INSTALLMENT_RELEASED: `You released a part for ${who}`,
                REFUNDED: `Refund to ${who}`,
              }[type];
              return (
                <Row key={id} title={<Link href={`/desk/invoices/${invoice.id}`}>{title}</Link>} text={invoice.number}>
                  <small>{showMoment(createdAt)}</small>
                </Row>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}

const Row = ({ title, text, children }: { title: ReactNode; text: string; children: ReactNode }) => (
  <li>
    <span>
      <b>{title}</b>
      <small>{text}</small>
    </span>
    {children}
  </li>
);
