"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Ranks } from "@/components/dash/ages";
import { ExpenseForm, sendReceipt, type ExpenseValues, type InvoiceChoice } from "@/components/dash/expense-form";
import { Icon, Token } from "@/components/dash/icons";
import { BigAmount, Choice, Confirm, Drawer, PageHead, Picture, Text, useChange } from "@/components/dash/kit";
import { requestJson } from "@/lib/client-api";
import { money, monthName, nearMonth, showDay, showTime, today } from "@/lib/dash/display";

export type Expense = ExpenseValues & {
  currency: string;
  voidedAt: Date | null;
  invoice: { number: string; client: { name: string } } | null;
  receipt: { contentType: string; size: number } | null;
};

type Filters = { category?: string; invoice?: string; q?: string };
type Figures = { spent: string; before: string; spending: { category: string; amount: string }[] };

function compare({ spent, before }: Figures, currency: string) {
  const last = monthName(new Date(Date.parse(`${today().slice(0, 7)}-01`) - 1));
  if (before === "0") return `You spent nothing in ${last}.`;
  const change = BigInt(spent) - BigInt(before);
  if (!change) return `The same as ${last}.`;
  return `${money(change > 0n ? change : -change, currency)} ${change > 0n ? "more" : "less"} than all of ${last}.`;
}

export function Expenses({
  base,
  invoices,
  currency,
  canManage,
  expenses,
  more,
  pages,
  filters = {},
  categories = [],
  totals = {},
  figures,
  linked,
  adding = false,
}: {
  base: string;
  invoices: InvoiceChoice[];
  currency: string;
  canManage: boolean;
  expenses: Expense[];
  more: boolean;
  pages: number;
  filters?: Filters;
  categories?: string[];
  /** What was spent in each month, of the expenses that match. */
  totals?: Record<string, string>;
  /** This month at a glance. Missing until something is spent. */
  figures?: Figures;
  linked?: Expense;
  /** Opens the form for a new one, from the address. */
  adding?: boolean;
}) {
  const router = useRouter();
  const [form, setForm] = useState<Expense | "new" | undefined>(adding ? "new" : undefined);
  const [openId, setOpenId] = useState(linked?.id);
  const open = expenses.find(({ id }) => id === openId) ?? (linked?.id === openId ? linked : undefined);
  const close = () => {
    setForm(undefined);
    // Without ?add, the same link can open the form again.
    if (adding) router.replace("/desk/expenses", { scroll: false });
  };
  const filter = (values: Filters & { pages?: string }) => {
    const query = new URLSearchParams(Object.entries(values).filter((entry): entry is [string, string] => Boolean(entry[1]))).toString();
    return `/desk/expenses${query && `?${query}`}`;
  };
  const go = (values: Filters) => router.push(filter(values), { scroll: false });
  const [search, setSearch] = useState(filters.q ?? "");
  const [finding, startFinding] = useTransition();
  const waiting = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(waiting.current), []);
  const find = (typed: string) => {
    setSearch(typed);
    clearTimeout(waiting.current);
    waiting.current = setTimeout(() => startFinding(() => router.replace(filter({ ...filters, q: typed.trim() }), { scroll: false })), 300);
  };
  const filtered = Boolean(filters.category || filters.invoice || filters.q);
  const months = new Map<string, Expense[]>();
  for (const expense of expenses) {
    const month = expense.incurredOn.toISOString().slice(0, 7);
    months.set(month, [...(months.get(month) ?? []), expense]);
  }

  return (
    <>
      <PageHead
        title="Expenses"
        lead={
          canManage
            ? "What your work costs you."
            : "Add what you spend on the job. An owner or admin sees the full list."
        }
      >
        <button type="button" className="button" onClick={() => setForm("new")}>
          <Icon name="plus" />
          Add an expense
        </button>
      </PageHead>
      {figures && (
        <>
          <div className="pair figures">
            <section className="panel black still">
              <div>
                <p>Spent in {monthName(today())}</p>
                <BigAmount>{money(figures.spent, currency)}</BigAmount>
              </div>
              <p>{compare(figures, currency)}</p>
            </section>
            <section className="panel agreed">
              <h2>Where it went</h2>
              {figures.spending.length ? (
                <Ranks rows={figures.spending.map(({ category, amount }) => ({ name: category, amount, href: filter({ category }) }))} currency={currency} />
              ) : (
                <p className="soft">Nothing spent in {monthName(today())} yet.</p>
              )}
            </section>
          </div>
          <div className="find">
            <div className="row picks">
              <Choice label="Category" hidden value={filters.category ?? ""} onChange={(event) => go({ ...filters, category: event.target.value })}>
                <option value="">Every category</option>
                {categories.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </Choice>
              <Choice label="Invoice" hidden value={filters.invoice ?? ""} onChange={(event) => go({ ...filters, invoice: event.target.value })}>
                <option value="">Every invoice</option>
                {invoices.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </Choice>
            </div>
            <div className="search">
              <Text
                label="Who you paid, or notes"
                hidden
                type="search"
                maxLength={100}
                placeholder="Who you paid, or notes"
                before={<Icon name="search" />}
                value={search}
                onChange={(event) => find(event.target.value)}
              />
            </div>
          </div>
        </>
      )}
      {expenses.length > 0 ? (
        <>
          {[...months].map(([month, list]) => (
            <section key={month} aria-busy={finding || undefined}>
              <header className="month-head">
                <h2>{nearMonth(month)}</h2>
                <small>{money(totals[month] ?? "0", currency)} spent</small>
              </header>
              <ul className="docs moves">
                {list.map((expense) => (
                  <Row key={expense.id} expense={expense} onOpen={() => setOpenId(expense.id)} />
                ))}
              </ul>
            </section>
          ))}
          {more && (
            <Link
              className="light"
              style={{ alignSelf: "flex-start" }}
              scroll={false}
              href={filter({ ...filters, pages: String(pages + 1) })}
            >
              Show more
            </Link>
          )}
        </>
      ) : filtered ? (
        <p className="soft">Nothing matches. Try another word or category.</p>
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
          invoiceId={filters.invoice}
          expense={form === "new" ? undefined : form}
          canAttach={canManage}
          onClose={close}
        />
      )}
      {open && !form && <OneExpense key={open.id} base={base} expense={open} onClose={() => setOpenId(undefined)} onEdit={() => setForm(open)} />}
    </>
  );
}

function Row({ expense, onOpen }: { expense: Expense; onOpen: () => void }) {
  const { id, vendor, category, incurredOn, invoice, receipt, voidedAt, amount, currency } = expense;
  return (
    <li>
      <Link
        href={`/desk/expenses?open=${id}`}
        scroll={false}
        onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey) return;
          // It's already here, so there's no need to load the page again.
          event.preventDefault();
          onOpen();
        }}
      >
        <Token name="expense" />
        <span className="who">
          <b title={vendor}>{vendor}</b>
          <small className="brief">{category}</small>
          <small className="clipped">
            {receipt && <Icon name="clip" size={14} />} {[receipt ? "Receipt" : "No receipt", invoice?.client.name].filter(Boolean).join(", ")}
          </small>
        </span>
        <span className="when" title={category}>
          {category}
        </span>
        <small className="when">{showDay(incurredOn)}</small>
        <span className="sum">
          {voidedAt ? <s className="soft">{money(amount, currency)}</s> : <span className="number">{money(amount, currency)}</span>}
          {voidedAt ? <small className="brief both">Voided</small> : <small className="brief">{showDay(incurredOn)}</small>}
        </span>
      </Link>
    </li>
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
