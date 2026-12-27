import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { Ages, Bar } from "@/components/dash/ages";
import { Flow } from "@/components/dash/flow";
import { BigAmount, PageHead, Picture } from "@/components/dash/kit";
import { getHome } from "@/lib/dash/data";
import { money, monthName, showDay, showMoment, showTime, today, count } from "@/lib/dash/display";
import { openBusiness } from "@/lib/dash/session";
import { currentFinancialMonth } from "@/lib/financial-overview";

export const metadata: Metadata = { title: "Home" };

export default async function Home() {
  const { user, business, canManage } = await openBusiness();
  if (!canManage) redirect("/desk/invoices");
  const { flow, spending, owed, transfers, late, drafts, reminders, monthly, events } = await getHome(business.id, user.id, currentFinancialMonth(), business.currency);
  const { currency } = business;

  const hour = new Date(Date.now() + 60 * 60_000).getUTCHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const needs = [
    ...transfers.map(({ id, invoiceId, client, amount, held }) => ({
      key: id,
      status: "Transfer to check",
      amount,
      text: held ? `From ${client}, maybe recorded already` : `${client} says it’s sent`,
      href: `/desk/invoices/${invoiceId}`,
      action: "Check it",
    })),
    ...late.map(({ id, client, amount, due, days }) => ({
      key: id,
      status: `${count(days, "day")} late`,
      amount,
      text: `${client}, due ${showDay(due, true)}`,
      href: `/desk/invoices/${id}`,
      action: "Remind",
    })),
    ...drafts.map(({ id, type, client, total }) => ({
      key: id,
      status: "Draft",
      amount: total,
      text: `${type === "QUOTE" ? "Quote" : "Invoice"} for ${client.name}`,
      href: `/desk/invoices/${id}`,
      action: "Finish it",
    })),
  ];
  const shownNeeds = 3;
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
  const names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const date = today();
  const show = (amount: string | bigint) => money(amount, currency);
  const spent = spending.reduce((sum, { amount }) => sum + BigInt(amount), 0n);
  const costs = spending.length > 4 ? [...spending.slice(0, 3), { category: "Everything else", amount: spending.slice(3).reduce((sum, { amount }) => sum + BigInt(amount), 0n) }] : spending;
  const moved = flow.some(({ moneyIn, moneyOut }) => moneyIn !== "0" || moneyOut !== "0");
  const more = needs.length - shownNeeds;

  return (
    <>
      <PageHead
        title={`${greeting}, ${user.name.split(" ")[0]}`}
        lead={`${names[new Date(date).getUTCDay()]} ${showDay(date, true)}. ${needs.length ? `${count(needs.length, "thing needs", "things need")} you today.` : "Nothing needs you today."}`}
      />

      <div className="pair">
        {owed.total > 0n ? (
          <section className="panel black owed">
            <Picture name="coins" priority />
            <div>
              <p>Owed to you</p>
              <BigAmount>{show(owed.total)}</BigAmount>
            </div>
            <Ages {...owed} currency={currency} />
            <Link className="light little" href="/desk/invoices?show=waiting">
              See unpaid invoices
            </Link>
          </section>
        ) : (
          <section className="panel black owed">
            <Picture name="paper" priority />
            <p className="big">{events.length ? "You’re all paid up." : "Send your first one."}</p>
            <div className="row">
              <Link className="light little" href="/desk/invoices/new">
                New invoice
              </Link>
              <Link className="button little" href="/desk/clients?add=1">
                Add a client
              </Link>
            </div>
          </section>
        )}
        <section className="panel">
          <h2>Needs you</h2>
          {needs.length ? (
            <ul className="rows">
              {needs.slice(0, shownNeeds).map(({ key, status, amount, text, href, action }) => (
                <li key={key}>
                  <span>
                    <b>{show(amount)}</b>
                    <small className="strong">{status}</small>
                    <small title={text}>{text}</small>
                  </span>
                  <Link className="light little" href={href}>
                    {action}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="soft">Transfers to check, late invoices and unfinished drafts show here.</p>
          )}
          {more > 0 && (
            <Link className="link" href="/desk/invoices">
              {more} more in Invoices
            </Link>
          )}
        </section>
      </div>

      {(moved || owed.clients.length > 0) && (
        <div className="pair">
          {moved ? (
            <Flow months={flow} currency={currency} />
          ) : (
            <section className="panel">
              <h2>Money in and out</h2>
              <p className="soft">Your months show here after your first payment or expense.</p>
            </section>
          )}
          <section className="panel">
            <div className="apart">
              <h2>Who owes you</h2>
              {owed.clients.length > 0 && (
                <Link className="link" href="/desk/invoices">
                  {owed.clients.length > 4 ? `See all ${owed.clients.length}` : "Invoices"}
                </Link>
              )}
            </div>
            {owed.clients.length ? (
              <ul className="ranks">
                {owed.clients.slice(0, 4).map(({ id, name, amount, late: overdue, days, due }) => (
                  <li key={id}>
                    <span>
                      <b title={name}>{name}</b>
                      <small className={days ? "strong" : undefined}>{days ? `${count(days, "day")} late` : due ? `Due ${showDay(due, true)}` : "No date yet"}</small>
                    </span>
                    <b className="number">{show(amount)}</b>
                    <Bar amount={amount} dark={overdue} most={owed.clients[0].amount} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="soft">Nobody owes you anything right now.</p>
            )}
          </section>
        </div>
      )}

      <div className="pair">
        <section className="panel black">
          <div>
            <h2>Majemu is on it</h2>
            <p>
              {coming.length
                ? "These go out on their own. You don’t have to do a thing."
                : "Reminders and monthly invoices show here before they go out. Nothing is lined up yet."}
            </p>
          </div>
          {coming.length > 0 && (
            <ol className="rows">
              {coming.map(({ key, title, text, when }) => (
                <Row key={key} title={title} text={text}>
                  <span className="number">{when}</span>
                </Row>
              ))}
            </ol>
          )}
        </section>
        <section className="panel">
          <div>
            <div className="apart">
              <h2>Where money went</h2>
              <Link className="link" href="/desk/expenses">
                Expenses
              </Link>
            </div>
            <p className="soft">{spent ? `${show(spent)} spent in ${monthName(date)}` : `Nothing spent in ${monthName(date)} yet.`}</p>
          </div>
          {costs.length > 0 && (
            <ul className="ranks">
              {costs.map(({ category, amount }) => (
                <li key={category}>
                  <b title={category}>{category}</b>
                  <b className="number">{show(amount)}</b>
                  <Bar amount={BigInt(amount)} most={costs.reduce((most, one) => (BigInt(one.amount) > most ? BigInt(one.amount) : most), 0n)} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {events.length > 0 && (
        <section className="panel">
          <h2>What just happened</h2>
          <ul className="rows full">
            {events.map(({ id, type, createdAt, invoice, amount }) => {
              const what = invoice.type === "QUOTE" ? "quote" : "invoice";
              const who = invoice.client.name;
              const title = {
                CREATED: "",
                SENT: `You shared ${what === "quote" ? "a quote" : "an invoice"} with ${who}`,
                VIEWED: `${who} opened your ${what}`,
                TRANSFER_REPORTED: `${who} said they sent ${amount ? money(amount, invoice.currency) : "a transfer"}`,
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
      <b title={typeof title === "string" ? title : undefined}>{title}</b>
      <small title={text}>{text}</small>
    </span>
    {children}
  </li>
);
