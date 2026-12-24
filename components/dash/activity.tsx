"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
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
    <section className="stack">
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
        <table>
          <thead>
            <tr>
              <th scope="col" style={{ width: "44%" }}>
                What
              </th>
              <th scope="col" style={{ width: "18%" }}>
                Kind
              </th>
              <th scope="col" style={{ width: "16%" }}>
                Date
              </th>
              <th scope="col" className="end" style={{ width: "22%" }}>
                Amount
              </th>
            </tr>
          </thead>
          <tbody>
            {page.activity.map((entry) => (
              <tr key={`${entry.type}-${entry.id}`}>
                <th scope="row">
                  <Link href={entry.type === "EXPENSE" ? `/desk/expenses?open=${entry.id}` : `/desk/invoices/${entry.invoiceId}`}>
                    <b>{entry.vendor ?? entry.clientName}</b>
                    <small>{entry.category ?? entry.invoiceNumber}</small>
                  </Link>
                </th>
                <td className="skip">{kinds[entry.type]}</td>
                <td>
                  <small>{showDay(entry.date)}</small>
                </td>
                <td className="end">
                  {entry.type === "PAYMENT" ? "+" : "−"}
                  {money(entry.amount, entry.currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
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
