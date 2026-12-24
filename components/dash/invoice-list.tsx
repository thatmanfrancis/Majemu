"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/dash/icons";
import { PageHead, Picture, Status, Text } from "@/components/dash/kit";
import type { DocumentRow } from "@/lib/dash/data";
import { count, money, showDay } from "@/lib/dash/display";

const kinds = {
  waiting: ({ status }: DocumentRow) => status === "SENT" || status === "PART_PAID",
  draft: ({ status }: DocumentRow) => status === "DRAFT",
  paid: ({ status }: DocumentRow) => status === "PAID",
  all: ({ status }: DocumentRow) => status !== "VOID",
  void: ({ status }: DocumentRow) => status === "VOID",
};
type Kind = keyof typeof kinds;

export function InvoiceList({ rows, currency, canManage }: { rows: DocumentRow[]; currency: string; canManage: boolean }) {
  const [kind, setKind] = useState<Kind>("all");
  const [search, setSearch] = useState("");

  const sum = (which: Kind, field: "balance" | "total") =>
    money(
      rows.filter(kinds[which]).reduce((total, row) => total + BigInt(row[field]), 0n),
      currency,
    );
  const tiles: [Kind, string, string][] = [
    ["waiting", "Waiting to be paid", sum("waiting", "balance")],
    ["draft", "Drafts", sum("draft", "total")],
    ["paid", "Paid", sum("paid", "total")],
    ["all", "All invoices", String(rows.filter(kinds.all).length)],
  ];
  const words = search.trim().toLowerCase();
  const shown = rows.filter((row) => kinds[kind](row) && `${row.client} ${row.number}`.toLowerCase().includes(words));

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

  return (
    <>
      <PageHead title="Invoices" lead={canManage ? undefined : "You can look, but only an owner or admin can make changes."}>
        {canManage && (
          <Link className="button" href="/desk/invoices/new">
            <Icon name="plus" />
            New invoice
          </Link>
        )}
      </PageHead>
      <div className="tiles">
        {tiles.map(([name, label, value]) => (
          <button key={name} type="button" className="tile" aria-pressed={kind === name} onClick={() => setKind(name)}>
            <small>{label}</small>
            <span className="big">{value}</span>
          </button>
        ))}
      </div>
      <div className="row">
        <div className="search">
          <Text
            label="Client or invoice number"
            hidden
            type="search"
            placeholder="Client or invoice number"
            before={<Icon name="search" />}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        {rows.some(kinds.void) && (
          <button type="button" className="link" aria-pressed={kind === "void"} onClick={() => setKind(kind === "void" ? "all" : "void")}>
            {kind === "void" ? "Hide cancelled" : "Show cancelled"}
          </button>
        )}
      </div>
      {shown.length ? (
        <table>
          <thead>
            <tr>
              <th scope="col" style={{ width: "38%" }}>
                Client
              </th>
              <th scope="col" style={{ width: "20%" }}>
                Status
              </th>
              <th scope="col" style={{ width: "18%" }}>
                Due
              </th>
              <th scope="col" className="end" style={{ width: "24%" }}>
                Amount
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <tr key={row.id}>
                <th scope="row">
                  <Link href={`/desk/invoices/${row.id}`}>
                    <b>{row.client}</b>
                    <small>{row.number}</small>
                  </Link>
                </th>
                <td>
                  <Status status={row.status} late={row.late > 0} />
                  {row.transfers > 0 && <small>{count(row.transfers, "transfer")} to check</small>}
                </td>
                <td className="skip">{row.status === "DRAFT" ? "Not sent" : row.due ? showDay(row.due) : "No date"}</td>
                <td className="end">
                  {money(row.total, row.currency)}
                  <small>
                    {row.late > 0
                      ? `${count(row.late, "day")} late`
                      : row.status === "PART_PAID"
                        ? `${money(row.balance, row.currency)} left`
                        : row.status === "SENT" && row.opened
                          ? "Opened"
                          : null}
                  </small>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="soft">Nothing here. {words ? "Try another name or number." : "Pick another group above."}</p>
      )}
    </>
  );
}
