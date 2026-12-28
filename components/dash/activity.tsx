"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Token } from "@/components/dash/icons";
import { Alert, Choice } from "@/components/dash/kit";
import { explain, requestJson } from "@/lib/client-api";
import { money, showDay, showMonth } from "@/lib/dash/display";

type Entry = {
  id: string;
  type: "PAYMENT" | "REFUND" | "EXPENSE";
  date: string;
  amount: string;
  currency: string;
  invoiceId: string | null;
  invoiceNumber: string | null;
  vendor: string | null;
  category: string | null;
  clientName: string | null;
};
type Page = { activity: Entry[]; nextCursor: string | null };

const kinds = { PAYMENT: "Payment", EXPENSE: "Expense", REFUND: "Refund" };

export function MonthPicker({ month, now }: { month: string; now: string }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [year, at] = now.split("-").map(Number);
  const months = Array.from({ length: 24 }, (_, back) => new Date(Date.UTC(year, at - 1 - back, 1)).toISOString().slice(0, 7));
  return (
    <Choice label="Month" hidden value={month} aria-busy={busy} onChange={(event) => start(() => router.push(`/desk/money?month=${event.target.value}`))}>
      {(months.includes(month) ? months : [month, ...months]).map((value) => (
        <option key={value} value={value}>
          {showMonth(value)}
        </option>
      ))}
    </Choice>
  );
}

export function Activity({ endpoint, first, month }: { endpoint: string; first: Page; month: string }) {
  const [page, setPage] = useState(first);
  const [kind, setKind] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function load(type: string, cursor?: string | null) {
    setBusy(true);
    setProblem("");
    try {
      const next = await requestJson<Page>(`${endpoint}${type && `&type=${type}`}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
      setPage((before) => (cursor ? { ...next, activity: [...before.activity, ...next.activity] } : next));
      setKind(type);
    } catch (error) {
      setProblem(explain(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="stack activity">
      <div className="apart fall">
        <h2>In and out</h2>
        <Choice label="Show" hidden value={kind} disabled={busy} onChange={(event) => load(event.target.value)}>
          <option value="">Everything</option>
          <option value="PAYMENT">Payments</option>
          <option value="EXPENSE">Expenses</option>
          <option value="REFUND">Refunds</option>
        </Choice>
      </div>
      <Alert>{problem}</Alert>
      {page.activity.length ? (
        <ul className="docs moves">
          {page.activity.map((entry) => (
            <li key={`${entry.type}-${entry.id}`}>
              <Link href={entry.type === "EXPENSE" ? `/desk/expenses?open=${entry.id}` : `/desk/invoices/${entry.invoiceId}`}>
                <Token name={entry.type === "EXPENSE" ? "expense" : "money"} dark={entry.type === "PAYMENT"} />
                <span className="who">
                  <b title={entry.vendor ?? entry.clientName ?? undefined}>{entry.vendor ?? entry.clientName}</b>
                  <small className="brief both">{entry.category ?? entry.invoiceNumber}</small>
                </span>
                <span className="when">{kinds[entry.type]}</span>
                <small className="when">{showDay(entry.date)}</small>
                <span className="sum">
                  <span className={entry.type === "PAYMENT" ? "number" : "number soft"}>
                    {entry.type === "PAYMENT" ? "+" : "−"}
                    {money(entry.amount, entry.currency)}
                  </span>
                  <small className="brief">{showDay(entry.date)}</small>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="soft">Nothing here for {month}.</p>
      )}
      {page.nextCursor && (
        <button type="button" className="light" disabled={busy} onClick={() => load(kind, page.nextCursor)}>
          Show more
        </button>
      )}
    </section>
  );
}
