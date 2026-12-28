"use client";

import Link from "next/link";
import { useState } from "react";
import { Ages, Bar } from "@/components/dash/ages";
import { Icon } from "@/components/dash/icons";
import { BigAmount, PageHead, Picture, Status, Text } from "@/components/dash/kit";
import type { DocumentRow, getInvoiceFigures } from "@/lib/dash/data";
import { count, initials, money, nearMonth, showDay, showMoment } from "@/lib/dash/display";

const kinds = {
  all: { name: "All", has: ({ status }: DocumentRow) => status !== "VOID" },
  waiting: { name: "Waiting", has: ({ status }: DocumentRow) => status === "SENT" || status === "PART_PAID" },
  late: { name: "Late", has: ({ late }: DocumentRow) => late > 0 },
  draft: { name: "Drafts", has: ({ status }: DocumentRow) => status === "DRAFT" },
  paid: { name: "Paid", has: ({ status }: DocumentRow) => status === "PAID" },
  void: { name: "Cancelled", has: ({ status }: DocumentRow) => status === "VOID" },
};
type Kind = keyof typeof kinds;

export function InvoiceList({
  rows,
  figures: { owed, speed },
  currency,
  canManage,
  show,
}: {
  rows: DocumentRow[];
  figures: Awaited<ReturnType<typeof getInvoiceFigures>>;
  currency: string;
  canManage: boolean;
  /** The group to start with, from the address. */
  show?: string | string[];
}) {
  const [kind, setKind] = useState<Kind>(typeof show === "string" && Object.hasOwn(kinds, show) ? (show as Kind) : "all");
  const [search, setSearch] = useState("");

  const groups = (Object.keys(kinds) as Kind[]).map((key) => ({ key, name: kinds[key].name, size: rows.filter(kinds[key].has).length }));
  const size = (key: Kind) => groups.find((group) => group.key === key)!.size;
  const words = search.trim().toLowerCase();
  const months = new Map<string, DocumentRow[]>();
  for (const row of rows) {
    if (!kinds[kind].has(row) || !`${row.client} ${row.number}`.toLowerCase().includes(words)) continue;
    const month = row.date.slice(0, 7);
    months.set(month, [...(months.get(month) ?? []), row]);
  }
  const shown = [...months].sort(([one], [other]) => other.localeCompare(one));

  if (!rows.length) {
    return (
      <>
        <PageHead title="Invoices" />
        <section className="hero empty black">
          <Picture name="paper" priority />
          <p className="big">{canManage ? "Send your first one." : "Nothing here yet."}</p>
          <div className="stack">
            <p style={{ maxWidth: "36ch" }}>
              {canManage
                ? "Add a client, say what you did, and share the link. Majemu does the chasing."
                : "Invoices show here once an owner or admin writes one."}
            </p>
            {canManage && (
              <div className="row">
                <Link className="light" href="/desk/invoices/new">
                  New invoice
                </Link>
                <Link className="button" href="/desk/clients?add=1">
                  Add a client
                </Link>
              </div>
            )}
          </div>
        </section>
      </>
    );
  }

  const waiting = size("waiting");
  const speeds = [
    { name: "On time", amount: speed.onTime },
    { name: "Up to a week late", amount: speed.week },
    { name: "Later than that", amount: speed.longer },
  ];
  const most = BigInt(Math.max(1, ...speeds.map(({ amount }) => amount)));
  return (
    <>
      <PageHead
        title="Invoices"
        lead={
          canManage
            ? `${waiting ? `${count(waiting, "is", "are")} waiting to be paid.` : "Nothing is waiting to be paid."}${size("late") ? ` ${count(size("late"), "is", "are")} late.` : ""}`
            : "You can look, but only an owner or admin can make changes."
        }
      />
      <div className="pair figures">
        <section className="panel black still">
          <div>
            <p>Waiting to be paid</p>
            <BigAmount>{money(owed.total, currency)}</BigAmount>
          </div>
          {owed.total > 0n ? <Ages {...owed} currency={currency} /> : <p>You’re all paid up.</p>}
        </section>
        <section className="panel speed">
          <div>
            <h2>How fast you get paid</h2>
            {speed.paid > 0 && (
              <>
                <p className="big">{speed.days ? count(speed.days, "day") : "Same day"}</p>
                <small>On average, after you send an invoice</small>
              </>
            )}
          </div>
          {speed.paid > 0 ? (
            <ul className="ranks">
              {speeds.map(({ name, amount }, index) => (
                <li key={name}>
                  <b>{name}</b>
                  <span className="number">{amount}</span>
                  <Bar amount={BigInt(amount)} dark={index ? 0n : BigInt(amount)} most={most} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="soft">When an invoice is paid in full, you’ll see here how long it took.</p>
          )}
        </section>
      </div>
      <div className="find">
        <div className="chips" role="group" aria-label="Show">
          {groups.map(
            ({ key, name, size }) =>
              (size > 0 || key === "all" || key === kind) && (
                <button key={key} type="button" className="chip" aria-pressed={kind === key} onClick={() => setKind(key)}>
                  {name} <span>{size}</span>
                </button>
              ),
          )}
        </div>
        <div className="search">
          <Text
            label="Client or invoice number"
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
            <small>
              {count(list.length, "invoice")}
              {list.every((row) => row.currency === currency) &&
                `, ${money(
                  list.reduce((total, row) => total + BigInt(row.total), 0n),
                  currency,
                )}`}
            </small>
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

function Row({ row }: { row: DocumentRow }) {
  const partPaid = row.status === "PART_PAID";
  const urgent = row.transfers > 0 || row.late > 0;
  const when = {
    DRAFT: "Not sent",
    PAID: row.paidAt ? `Paid ${showMoment(row.paidAt)}` : "",
    VOID: "",
  }[row.status];
  // The two short lines that a phone shows in place of the number, the label and the date.
  const state = row.transfers
    ? "Transfer to check"
    : row.late
      ? "Late"
      : { DRAFT: "Draft", SENT: row.opened ? "Opened" : "Sent", PART_PAID: "Part paid", PAID: "Paid", VOID: "Cancelled" }[row.status];
  const side = row.late
    ? `${count(row.late, "day")} late`
    : partPaid
      ? `${money(row.balance, row.currency)} left`
      : { DRAFT: "Not sent", SENT: row.due ? `Due ${showDay(row.due)}` : "No due date", PAID: row.paidAt ? showMoment(row.paidAt) : "", VOID: "" }[row.status];
  return (
    <li>
      <Link href={`/desk/invoices/${row.id}`}>
        <span className={urgent ? "token dark" : "token"} aria-hidden="true">
          {initials(row.client)}
        </span>
        <span className="who">
          <b title={row.client}>{row.client}</b>
          <small>{row.number}</small>
          <small className="brief">{state}</small>
        </span>
        <Status status={row.status} late={row.late > 0} />
        <small className={urgent ? "when strong" : "when"}>
          {row.transfers
            ? `${row.transfers > 1 ? count(row.transfers, "transfer") : "Transfer"} to check`
            : (when ?? (row.late ? `${count(row.late, "day")} late` : row.due ? `Due ${showDay(row.due)}` : "No due date"))}
        </small>
        <span className="sum">
          <span className="number">{money(row.total, row.currency)}</span>
          <small className={row.late ? "brief strong" : "brief"}>{side}</small>
          {partPaid ? <small>{money(row.balance, row.currency)} left</small> : row.status === "SENT" && row.opened && <small>Opened</small>}
          {partPaid && (
            <span className="meter" aria-hidden="true">
              <i className="full" style={{ flex: Number(row.paid) }} />
              <i style={{ flex: Number(row.balance) }} />
            </span>
          )}
        </span>
      </Link>
    </li>
  );
}
