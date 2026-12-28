"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/dash/icons";
import { BigAmount, PageHead, Picture, Status, Text } from "@/components/dash/kit";
import type { listQuotes } from "@/lib/dash/data";
import { count, initials, money, nearMonth, showDay } from "@/lib/dash/display";

type Quote = Awaited<ReturnType<typeof listQuotes>>[number];
const kinds = { ALL: "All", ACCEPTED: "Said yes", SENT: "Waiting", INVOICED: "Invoiced", ENDED: "Ended", DRAFT: "Drafts", VOID: "Cancelled" };
type Kind = keyof typeof kinds;
const create = "/desk/invoices/new?type=quote";
const ready = 3;

export function QuoteList({ rows, currency, canManage }: { rows: Quote[]; currency: string; canManage: boolean }) {
  const [kind, setKind] = useState<Kind>("ALL");
  const [search, setSearch] = useState("");

  const of = (key: Kind) => rows.filter(({ status }) => (key === "ALL" ? status !== "VOID" : status === key));
  const words = search.trim().toLowerCase();
  const months = new Map<string, Quote[]>();
  for (const row of of(kind)) {
    if (!`${row.client} ${row.number}`.toLowerCase().includes(words)) continue;
    const month = row.date.slice(0, 7);
    months.set(month, [...(months.get(month) ?? []), row]);
  }
  const shown = [...months].sort(([one], [other]) => other.localeCompare(one));

  if (!rows.length) {
    return (
      <>
        <PageHead title="Quotes" lead="Agree on the price before you start." />
        <section className="hero empty black">
          <Picture name="pen" priority />
          <p className="big">Agree first. Work after.</p>
          <div className="stack">
            <p style={{ maxWidth: "36ch" }}>
              {canManage
                ? "Send a price your client can say yes to, then turn it into an invoice in one tap."
                : "Quotes show here once an owner or admin writes one."}
            </p>
            {canManage && (
              <Link className="light" href={create}>
                New quote
              </Link>
            )}
          </div>
        </section>
      </>
    );
  }

  const waiting = of("SENT");
  const agreed = of("ACCEPTED");
  const yes = agreed.length + of("INVOICED").length;
  const answered = yes + of("ENDED").length;
  const next = waiting.flatMap(({ due }) => due ?? []).sort()[0];
  return (
    <>
      <PageHead
        title="Quotes"
        lead={
          agreed.length
            ? `${count(agreed.length, "client")} said yes. ${canManage ? "Send the invoice while it’s fresh." : ""}`
            : waiting.length
              ? `${count(waiting.length, "is", "are")} waiting for a yes.`
              : "Agree on the price before you start."
        }
      >
        {canManage && (
          <Link className="button" href={create}>
            <Icon name="plus" />
            New quote
          </Link>
        )}
      </PageHead>
      <div className="pair figures">
        <section className="panel black still">
          <div>
            <p>Waiting for a yes</p>
            <BigAmount>
              {money(
                waiting.reduce((sum, row) => (row.currency === currency ? sum + BigInt(row.total) : sum), 0n),
                currency,
              )}
            </BigAmount>
          </div>
          <p>
            {waiting.length
              ? `${count(waiting.length, "quote")}, ${waiting.filter(({ opened }) => opened).length || "none"} opened.${next ? ` The next one ends on ${showDay(next, true)}.` : ""}`
              : "Every quote you sent has an answer."}
          </p>
        </section>
        <section className="panel agreed">
          <div className="apart">
            <h2>Ready to invoice</h2>
            {answered > 0 && (
              <small>
                {yes} of {answered} said yes
              </small>
            )}
          </div>
          {agreed.length ? (
            <ul className="rows full">
              {agreed.slice(0, ready).map((row) => (
                <li key={row.id}>
                  <span>
                    <b title={row.client}>{row.client}</b>
                    <small>{money(row.total, row.currency)}</small>
                  </span>
                  <Link className="light little" href={canManage ? `/desk/invoices/new?from=${row.id}` : `/desk/invoices/${row.id}`}>
                    {canManage ? "Make the invoice" : "Open"}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="soft">When a client says yes, the quote shows here until you make its invoice.</p>
          )}
          {agreed.length > ready && (
            <button type="button" className="link" onClick={() => setKind("ACCEPTED")}>
              See all {agreed.length}
            </button>
          )}
        </section>
      </div>
      <div className="find">
        <div className="chips" role="group" aria-label="Show">
          {(Object.keys(kinds) as Kind[]).map((key) => {
            const size = of(key).length;
            return (
              (size > 0 || key === "ALL" || key === kind) && (
                <button key={key} type="button" className="chip" aria-pressed={kind === key} onClick={() => setKind(key)}>
                  {kinds[key]} <span>{size}</span>
                </button>
              )
            );
          })}
        </div>
        <div className="search">
          <Text
            label="Client or quote number"
            hidden
            type="search"
            placeholder="Client or number"
            before={<Icon name="search" />}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      </div>
      {shown.map(([month, list]) => (
        <section key={month}>
          <header className="month-head">
            <h2>{nearMonth(month)}</h2>
            <small>{count(list.length, "quote")}</small>
          </header>
          <ul className="docs">
            {list.map((row) => (
              <Row key={row.id} row={row} />
            ))}
          </ul>
        </section>
      ))}
      {!shown.length && <p className="soft">Nothing here. {words ? "Try another name or number." : "Pick another group above."}</p>}
    </>
  );
}

function Row({ row }: { row: Quote }) {
  const agreed = row.status === "ACCEPTED";
  const until = {
    DRAFT: "Not sent",
    SENT: row.due ? `Until ${showDay(row.due)}` : "No end date",
    ACCEPTED: "Make the invoice",
    ENDED: row.due ? `Ended ${showDay(row.due)}` : "",
  }[row.status];
  const state = { DRAFT: "Draft", SENT: row.opened ? "Opened" : "Sent", ACCEPTED: "Said yes", ENDED: "No answer", INVOICED: "Invoiced", VOID: "Cancelled" }[row.status];
  return (
    <li>
      <Link href={`/desk/invoices/${row.id}`}>
        <span className={agreed ? "token dark" : "token"} aria-hidden="true">
          {initials(row.client)}
        </span>
        <span className="who">
          <b title={row.client}>{row.client}</b>
          <small>{row.number}</small>
          <small className="brief">{state}</small>
        </span>
        <Status status={row.status} />
        <small className={agreed ? "when strong" : "when"}>{until}</small>
        <span className="sum">
          <span className="number">{money(row.total, row.currency)}</span>
          <small className={agreed ? "brief strong" : "brief"}>{until}</small>
          {row.status === "SENT" && row.opened && <small>Opened</small>}
        </span>
      </Link>
    </li>
  );
}
