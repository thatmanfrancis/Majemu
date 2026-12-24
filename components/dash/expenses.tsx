"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ExpenseForm, sendReceipt, type ExpenseValues, type InvoiceChoice } from "@/components/dash/expense-form";
import { Icon } from "@/components/dash/icons";
import { Choice, Confirm, Drawer, PageHead, Picture, useChange } from "@/components/dash/kit";
import { requestJson } from "@/lib/client-api";
import { money, monthName, showDay, showTime, today } from "@/lib/dash/display";

export type Expense = ExpenseValues & {
  currency: string;
  voidedAt: Date | null;
  invoice: { number: string; client: { name: string } } | null;
  receipt: { contentType: string; size: number } | null;
};

export function Expenses({
  base,
  invoices,
  invoiceId,
  currency,
  canManage,
  expenses,
  more,
  pages,
  spent,
  linked,
}: {
  base: string;
  invoices: InvoiceChoice[];
  invoiceId?: string;
  currency: string;
  canManage: boolean;
  expenses: Expense[];
  more: boolean;
  pages: number;
  spent?: string;
  linked?: Expense;
}) {
  const router = useRouter();
  const [form, setForm] = useState<Expense | "new">();
  const [openId, setOpenId] = useState(linked?.id);
  const open = expenses.find(({ id }) => id === openId) ?? (linked?.id === openId ? linked : undefined);
  const filter = (id: string) => `/desk/expenses${id && `?invoice=${id}`}`;

  return (
    <>
      <PageHead
        title="Expenses"
        lead={
          spent !== undefined
            ? `${money(spent, currency)} spent in ${monthName(today())}.`
            : "Add what you spend on the job. An owner or admin sees the full list."
        }
      >
        <button type="button" className="button" onClick={() => setForm("new")}>
          <Icon name="plus" />
          Add an expense
        </button>
      </PageHead>
      {canManage && (expenses.length > 0 || invoiceId) && (
        <div className="row">
          <Choice label="Invoice" hidden value={invoiceId ?? ""} onChange={(event) => router.push(filter(event.target.value))}>
            <option value="">All expenses</option>
            {invoices.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Choice>
        </div>
      )}
      {expenses.length > 0 ? (
        <>
          <table>
            <thead>
              <tr>
                <th scope="col" style={{ width: "40%" }}>
                  Paid to
                </th>
                <th scope="col" style={{ width: "22%" }}>
                  For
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
              {expenses.map((expense) => (
                <tr key={expense.id}>
                  <th scope="row">
                    <button type="button" className="open" onClick={() => setOpenId(expense.id)}>
                      <b>{expense.vendor}</b>
                      <small>
                        {expense.receipt && <Icon name="clip" size={14} />}{" "}
                        {[expense.receipt ? "Receipt" : "No receipt", expense.invoice?.client.name].filter(Boolean).join(", ")}
                      </small>
                    </button>
                  </th>
                  <td className="skip">{expense.category}</td>
                  <td>{expense.voidedAt ? <span className="status void">Voided</span> : <small>{showDay(expense.incurredOn)}</small>}</td>
                  <td className="end">
                    {expense.voidedAt ? <s className="soft">{money(expense.amount, expense.currency)}</s> : money(expense.amount, expense.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {more && (
            <Link
              className="light"
              style={{ alignSelf: "flex-start" }}
              scroll={false}
              href={`${filter(invoiceId ?? "")}${invoiceId ? "&" : "?"}pages=${pages + 1}`}
            >
              Show more
            </Link>
          )}
        </>
      ) : invoiceId ? (
        <p className="soft">Nothing spent on this invoice yet.</p>
      ) : (
        <section className="hero empty black">
          <Picture name="coins" />
          <p className="big">Know what you keep.</p>
          <div className="stack">
            <p style={{ maxWidth: "36ch" }}>Add what a job cost you, with the receipt, and Money shows what’s really left.</p>
            <button type="button" className="light" onClick={() => setForm("new")}>
              Add an expense
            </button>
          </div>
        </section>
      )}
      {form && (
        <ExpenseForm
          base={base}
          invoices={invoices}
          invoiceId={invoiceId}
          expense={form === "new" ? undefined : form}
          canAttach={canManage}
          onClose={() => setForm(undefined)}
        />
      )}
      {open && !form && <OneExpense key={open.id} base={base} expense={open} onClose={() => setOpenId(undefined)} onEdit={() => setForm(open)} />}
    </>
  );
}

type Values = { amount: string; incurredOn: string; vendor: string; category: string; notes: string | null; invoiceId: string | null };
type Entry = {
  id: string;
  type: "CREATED" | "UPDATED" | "VOIDED";
  createdAt: string;
  actor: { name: string | null } | null;
  before: Values | null;
  after: Values | null;
};

function describe({ type, before, after }: Entry, currency: string) {
  if (type === "CREATED") return "Recorded";
  if (type === "VOIDED") return "Voided";
  const show = {
    amount: (values: Values) => money(values.amount, currency),
    incurredOn: (values: Values) => showDay(values.incurredOn, true),
    vendor: (values: Values) => values.vendor,
    category: (values: Values) => values.category,
  };
  const names = { amount: "Amount", incurredOn: "Date", vendor: "Paid to", category: "Category" };
  const changed = (Object.keys(names) as (keyof typeof names)[]).filter((field) => before?.[field] !== after?.[field]);
  const other = [before?.notes !== after?.notes && "Notes", before?.invoiceId !== after?.invoiceId && "Invoice"].filter(Boolean);
  return (
    [
      ...changed.map((field) => `${names[field]} changed from ${show[field](before!)} to ${show[field](after!)}`),
      ...other.map((name) => `${name} changed`),
    ].join(". ") || "Changed"
  );
}

function OneExpense({ base, expense, onClose, onEdit }: { base: string; expense: Expense; onClose: () => void; onEdit: () => void }) {
  const { busy, problem, run, setProblem } = useChange();
  const [history, setHistory] = useState<Entry[]>();
  const [voiding, setVoiding] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const endpoint = `${base}/expenses/${expense.id}`;
  const { receipt } = expense;

  useEffect(() => {
    let gone = false;
    requestJson<{ history: Entry[] }>(`${endpoint}/history`).then(
      (result) => !gone && setHistory(result.history),
      () => !gone && setHistory([]),
    );
    return () => {
      gone = true;
    };
  }, [endpoint]);

  const attach = (chosen?: File) =>
    chosen &&
    run(async () => {
      await sendReceipt(base, expense.id, chosen);
      return "Receipt added.";
    });
  const detach = () =>
    run(async () => {
      await requestJson(`${endpoint}/receipt`, { method: "DELETE" });
      return "Receipt removed.";
    });
  const makeVoid = async () => {
    const done = await run(async () => {
      await requestJson(endpoint, { method: "DELETE" });
      return "Voided. It no longer counts.";
    });
    if (done) onClose();
  };

  return (
    <>
      <Drawer
        title={expense.vendor}
        onClose={onClose}
        problem={voiding ? undefined : problem}
        foot={
          !expense.voidedAt && (
            <>
              <button type="button" className="light" onClick={() => (setProblem(""), setVoiding(true))}>
                Void it
              </button>
              <button type="button" className="button" onClick={onEdit}>
                Edit expense
              </button>
            </>
          )
        }
      >
        <div className="card black">
          <p>
            {showDay(expense.incurredOn, true)}, {expense.category}
          </p>
          <p className="big" style={{ fontSize: 44 }}>
            {money(expense.amount, expense.currency)}
          </p>
          {expense.voidedAt ? (
            <small>Voided. It doesn’t count in Money.</small>
          ) : (
            expense.invoice && (
              <small>
                For {expense.invoice.client.name}, {expense.invoice.number}
              </small>
            )
          )}
        </div>
        <div className="card">
          {receipt ? (
            <>
              <div className="apart">
                <span>
                  <b>Receipt</b>
                  <small>
                    {receipt.contentType === "application/pdf" ? "PDF" : "Photo"}, {Math.max(1, Math.round(receipt.size / 1024))} KB
                  </small>
                </span>
                <a className="light little" href={`${endpoint}/receipt`} download>
                  Download
                </a>
              </div>
              {!expense.voidedAt && (
                <div className="row" style={{ gap: 20 }}>
                  <button type="button" className="link" disabled={busy} onClick={() => file.current?.click()}>
                    Replace
                  </button>
                  <button type="button" className="link" disabled={busy} onClick={detach}>
                    Remove
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="apart">
              <span>
                <b>No receipt</b>
                <small>PDF, JPEG or PNG, up to 5 MB</small>
              </span>
              {!expense.voidedAt && (
                <button type="button" className="light little" disabled={busy} onClick={() => file.current?.click()}>
                  Add one
                </button>
              )}
            </div>
          )}
          <input
            ref={file}
            type="file"
            hidden
            aria-label="Receipt"
            accept="application/pdf,image/jpeg,image/png"
            onChange={(event) => (attach(event.target.files?.[0]), (event.target.value = ""))}
          />
        </div>
        {expense.notes && <p style={{ whiteSpace: "pre-line" }}>{expense.notes}</p>}
        <h3>Changes</h3>
        <ol className="time">
          {history?.map((entry) => (
            <li key={entry.id} className={entry.type === "UPDATED" ? "strong" : undefined}>
              <span>
                <b>{describe(entry, expense.currency)}</b>
                <small>
                  {entry.actor?.name ? `${entry.actor.name.split(" ")[0]}, ` : ""}
                  {showTime(entry.createdAt, true)}
                </small>
              </span>
            </li>
          ))}
        </ol>
      </Drawer>
      {voiding && (
        <Confirm title="Void this expense?" yes="Void it" busy={busy} problem={problem} onYes={makeVoid} onClose={() => (setProblem(""), setVoiding(false))}>
          It stays in the list, crossed out, but no longer counts in Money. You can’t undo it.
        </Confirm>
      )}
    </>
  );
}
