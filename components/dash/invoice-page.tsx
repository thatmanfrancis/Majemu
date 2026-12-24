"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ExpenseForm } from "@/components/dash/expense-form";
import { Area, BigAmount, Choice, Confirm, CopyLink, Drawer, Moment, PageHead, Problem, Status, Text, useAddress, useChange } from "@/components/dash/kit";
import { usePayments } from "@/components/dash/payments";
import { Paper } from "@/components/dash/paper";
import { requestJson } from "@/lib/client-api";
import type { Document } from "@/lib/dash/data";
import { count, methods, money, showDay, showMoment, showTime, today } from "@/lib/dash/display";

type Seller = { name: string; address: string | null };

export function InvoicePage({
  invoice,
  base,
  canManage,
  seller,
  shared,
}: {
  invoice: Document;
  base: string;
  canManage: boolean;
  seller: Seller;
  shared: boolean;
}) {
  const { details, client, parts, path } = invoice;
  const address = useAddress(path);
  const router = useRouter();
  const { busy, problem, run, setProblem } = useChange();
  const [open, setOpen] = useState<"reminder" | "message" | "cancel" | "expense">();
  const endpoint = `${base}/invoices/${details.id}`;
  const payments = usePayments({ endpoint: `${endpoint}/payments`, invoice, canManage });
  const show = (amount: string | bigint) => money(amount, details.currency);

  const quote = details.type === "QUOTE";
  const thing = quote ? "quote" : "invoice";
  const waiting = details.status === "SENT" || details.status === "PART_PAID";
  const live = waiting || details.status === "PAID";
  const home = `/desk/invoices/${details.id}`;
  const close = () => setOpen(undefined);
  const start = (which: typeof open) => {
    setProblem("");
    setOpen(which);
  };
  const nextReminders = invoice.reminders.filter(({ status }) => status === "PENDING");

  const release = (id: string) =>
    run(async () => {
      await requestJson(`${endpoint}/installments/${id}/release`, { method: "POST" });
      return "Released. Your client can pay it now.";
    });
  const cancel = async () => {
    const done = await run(async () => {
      await requestJson(`${endpoint}/cancel`, { method: "POST" });
      return `The ${thing} is cancelled.`;
    });
    if (done) close();
  };

  return (
    <>
      <PageHead
        title={client.name}
        lead={`${details.number}, ${invoice.sentAt ? `sent ${showMoment(invoice.sentAt, true)}` : "not sent yet"}${invoice.monthly ? ", monthly" : ""}`}
        back={quote ? { name: "Quotes", href: "/desk/quotes" } : { name: "Invoices", href: "/desk/invoices" }}
      >
        {live && (
          <>
            <CopyLink path={path} className="light" />
            <a className="light" href={path} target="_blank" rel="noreferrer">
              Open {thing}
            </a>
          </>
        )}
        {canManage && quote && live && (
          <Link className="button" href={`/desk/invoices/new?from=${details.id}`}>
            Turn into an invoice
          </Link>
        )}
        {canManage && !quote && waiting && (
          <button type="button" className="button" onClick={payments.record}>
            Record a payment
          </button>
        )}
      </PageHead>

      <section className="hero black">
        <div className="apart start fall">
          <div>
            <p>{quote ? "Your price" : details.status === "PAID" ? "Paid in full" : details.amountPaid === "0" ? "Waiting for" : "Paid so far"}</p>
            <BigAmount>{show(quote || details.amountPaid === "0" ? details.total : details.amountPaid)}</BigAmount>
          </div>
          {!quote && details.status === "PART_PAID" ? (
            <div>
              <p>Still owed</p>
              <p className="big small">{show(details.balance)}</p>
            </div>
          ) : (
            <Status status={details.status} late={invoice.late > 0} />
          )}
        </div>
        {!quote && details.status !== "VOID" ? (
          <div>
            <PartsBar invoice={invoice} />
            {parts.length > 1 ? (
              <div className="under">
                {parts.map((part) => (
                  <div key={part.id} style={{ flex: `${part.share} 1 0` }}>
                    <b>{part.title}</b>
                    <small>{partState(part)}</small>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ marginTop: 14 }}>
                {details.status === "PAID"
                  ? "Nothing left to pay."
                  : invoice.late
                    ? `${count(invoice.late, "day")} late. It was due ${showDay(invoice.due!, true)}.`
                    : invoice.due
                      ? `Due ${showDay(invoice.due, true)}.`
                      : "No due date."}
              </p>
            )}
          </div>
        ) : (
          <p>
            {details.status === "VOID"
              ? "Cancelled. The link no longer works."
              : details.dueDate
                ? `Good until ${showDay(details.dueDate, true)}.`
                : "No end date."}
          </p>
        )}
      </section>

      <div className="beside">
        <div className="stack far">
          {payments.waiting}
          {parts.length > 0 && (
            <section className="stack">
              <h2>Parts</h2>
              <ul className="list">
                {parts.map((part) => (
                  <li key={part.id}>
                    <span>
                      <b>
                        {part.title}, {part.share}%
                      </b>
                      <small>{part.held && part.left !== "0" ? "Waiting for you to release it" : partState(part)}</small>
                    </span>
                    <span className="row" style={{ flexWrap: "nowrap" }}>
                      <span className="number">{show(part.amount)}</span>
                      {canManage && waiting && part.held && part.left !== "0" && !quote && (
                        <button type="button" className="light little" disabled={busy} onClick={() => release(part.id)}>
                          Release
                        </button>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
              {problem && !open && (
                <p role="alert" className="alert">
                  {problem}
                </p>
              )}
            </section>
          )}
          {!quote && (
            <section className="stack">
              <h2>Payments</h2>
              {invoice.payments.length ? (
                <ul className="list">
                  {invoice.payments.map((payment) => (
                    <li key={payment.id}>
                      <span>
                        <b>{methods[payment.method]}</b>
                        <small>
                          {payment.paidAt ? showMoment(payment.paidAt, true) : payment.status === "PENDING" ? "Not confirmed yet" : "Didn’t go through"}
                          {payment.confirmedBy === "BANK_FEED" && ", found in your bank"}
                          {payment.refunded !== "0" && `, ${show(payment.refunded)} refunded`}
                        </small>
                      </span>
                      <span className="row" style={{ justifyContent: "flex-end", gap: 16 }}>
                        <span className="number">{show(payment.amount)}</span>
                        {payment.receiptPath && (
                          <a className="link" href={payment.receiptPath} target="_blank" rel="noreferrer">
                            Receipt
                          </a>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="soft">Nothing yet. Payments show here with their receipts.</p>
              )}
            </section>
          )}
          <section className="stack">
            <h2>What happened</h2>
            <ol className="time">
              {invoice.events.map(({ id, type, createdAt, amount }) => {
                const paid = amount ? `${show(amount)} paid` : "Paid";
                const title = {
                  CREATED: "Draft created",
                  SENT: "Shared",
                  VIEWED: `First opened by ${client.name}`,
                  PART_PAID: paid,
                  PAID: `${paid}, in full`,
                  REMINDER: "Reminder sent by email",
                  INSTALLMENT_RELEASED: "Part released",
                  REFUNDED: "Refunded",
                }[type];
                return (
                  <li key={id} className={["VIEWED", "PAID", "PART_PAID"].includes(type) ? "strong" : undefined}>
                    <span>
                      <b>{title}</b>
                      <small>{showTime(createdAt, true)}</small>
                    </span>
                  </li>
                );
              })}
            </ol>
          </section>
        </div>

        <div className="stack">
          {!quote && waiting && (
            <section className="card">
              <div className="apart">
                <h2>Reminders</h2>
                {canManage && invoice.email && (
                  <button type="button" className="link" onClick={() => start("reminder")}>
                    Add one
                  </button>
                )}
              </div>
              {invoice.reminders.length ? (
                <ul className="list">
                  {invoice.reminders.map((reminder) => (
                    <li key={reminder.id}>
                      <span>
                        <b>{showTime(reminder.scheduledAt, true)}</b>
                        <small>{reminder.installment ? `For ${reminder.installment.title}, by email` : "By email"}</small>
                      </span>
                      {reminder.id === nextReminders[0]?.id ? (
                        <span className="status">Next</span>
                      ) : (
                        reminder.status !== "PENDING" && <small>{{ SENT: "Sent", FAILED: "Didn’t send", CANCELED: "Not needed" }[reminder.status]}</small>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="soft">
                  {invoice.email
                    ? "None set. Add one and we’ll email your client for you."
                    : `${client.name} had no email when you shared this, so we can’t remind them.`}
                </p>
              )}
            </section>
          )}
          {live && (
            <section className="card">
              <div className="apart">
                <h2>Your message</h2>
                {canManage && (
                  <button type="button" className="link" onClick={() => start("message")}>
                    {details.message ? "Change" : "Add"}
                  </button>
                )}
              </div>
              <p className={details.message ? undefined : "soft"}>{details.message ? `“${details.message}”` : "No message on this one."}</p>
              {invoice.edits.length > 0 && (
                <small>
                  Changed {invoice.edits.length === 1 ? "once" : `${invoice.edits.length} times`}, {showMoment(invoice.edits[0].editedAt, true)}
                </small>
              )}
            </section>
          )}
          {canManage && !quote && details.status !== "VOID" && (
            <section className="card">
              <div className="apart">
                <h2>What it cost you</h2>
                <button type="button" className="link" onClick={() => start("expense")}>
                  Add
                </button>
              </div>
              {invoice.expenses.length ? (
                <ul className="list">
                  {invoice.expenses.map((expense) => (
                    <li key={expense.id}>
                      <span>
                        <Link href={`/desk/expenses?open=${expense.id}`}>
                          <b>{expense.vendor}</b>
                        </Link>
                        <small>{showDay(expense.incurredOn, true)}</small>
                      </span>
                      <span className="number">{show(expense.amount)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="soft">Add what you spent on this job, like transport or a helper.</p>
              )}
            </section>
          )}
          {canManage && details.notes && (
            <section className="card">
              <h2>Private notes</h2>
              <p style={{ whiteSpace: "pre-line" }}>{details.notes}</p>
            </section>
          )}
          <section className="stack">
            <Paper
              style={details.effectiveStyle}
              invoice={{
                ...details,
                seller,
                client,
                issueDate: new Date(details.issueDate).toISOString(),
                dueDate: details.dueDate && new Date(details.dueDate).toISOString(),
                items: details.items.map((item) => ({ ...item, quantity: item.qty })),
              }}
            />
            {live && <small>Prices and dates were locked when you shared it.</small>}
            {canManage && (
              <div className="row" style={{ gap: 20 }}>
                {!quote && (
                  <Link className="link" href={`/desk/invoices/new?from=${details.id}`}>
                    Make a copy
                  </Link>
                )}
                {details.status === "SENT" && (
                  <button type="button" className="link" onClick={() => start("cancel")}>
                    Cancel {thing}
                  </button>
                )}
              </div>
            )}
          </section>
        </div>
      </div>

      {payments.dialogs}
      {open === "reminder" && <ReminderForm invoice={invoice} endpoint={endpoint} onClose={close} />}
      {open === "message" && <MessageForm invoice={invoice} endpoint={endpoint} onClose={close} />}
      {open === "expense" && (
        <ExpenseForm base={base} invoices={[{ id: details.id, name: `${client.name}, ${details.number}` }]} invoiceId={details.id} canAttach onClose={close} />
      )}
      {open === "cancel" && (
        <Confirm title={`Cancel this ${thing}?`} yes={`Cancel the ${thing}`} busy={busy} problem={problem} onClose={close} onYes={cancel}>
          The link stops working and no more reminders go out. {client.name} won’t be told, and you can’t undo it.
        </Confirm>
      )}
      {shared && live && (
        <Moment picture="mail" small={`${details.number} for ${client.name}`} title="Ready. Send the link." onClose={() => router.replace(home)}>
          <Text label="Link" hidden readOnly value={address} onFocus={(event) => event.target.select()} />
          <div className="row">
            <CopyLink path={path} className="light" />
            <a className="button" href={path} target="_blank" rel="noreferrer">
              Open it
            </a>
            <Link className="button" href={home} replace>
              Go to {thing}
            </Link>
          </div>
          <p>
            Your client doesn’t need an account.{" "}
            {nextReminders.length === 1
              ? `We’ll remind them on ${showMoment(nextReminders[0].scheduledAt, true)}.`
              : nextReminders.length > 1 && `We’ll remind them ${nextReminders.length} times, starting ${showMoment(nextReminders[0].scheduledAt, true)}.`}
          </p>
        </Moment>
      )}
    </>
  );
}

function partState({ left, amount, dueDate, held }: Document["parts"][number]) {
  if (left === "0") return "Paid";
  if (held) return "Not released";
  if (left !== amount) return "Part paid";
  return dueDate ? `Due ${showDay(dueDate)}` : "No due date";
}

/** Paid parts are full, the next ones are striped, and the ones being held are empty. */
function PartsBar({ invoice: { details, parts } }: { invoice: Document }) {
  const rows = parts.length
    ? parts.map(({ amount, left, held }) => ({ paid: BigInt(amount) - BigInt(left), left: BigInt(left), held }))
    : [{ paid: BigInt(details.amountPaid), left: BigInt(details.balance), held: false }];
  const paid = details.total === "0" ? 100 : Math.round((Number(details.amountPaid) / Number(details.total)) * 100);
  return (
    <div className="meter tall" role="img" aria-label={`${paid}% paid`}>
      {rows.flatMap((row, index) => [
        row.paid > 0n && <i key={`${index}-paid`} className="full" style={{ flex: Number(row.paid) }} />,
        row.left > 0n && <i key={`${index}-left`} className={row.held ? undefined : "half"} style={{ flex: Number(row.left) }} />,
      ])}
    </div>
  );
}

function ReminderForm({ invoice, endpoint, onClose }: { invoice: Document; endpoint: string; onClose: () => void }) {
  const { busy, problem, run } = useChange();
  const parts = invoice.parts.filter(({ left }) => left !== "0");
  const [part, setPart] = useState(parts.find(({ held }) => !held)?.id ?? "");
  const [date, setDate] = useState(today);
  const [time, setTime] = useState("");
  const show = (amount: string) => money(amount, invoice.details.currency);

  const save = async () => {
    const saved = await run(async () => {
      const at = new Date(`${date}T${time}:00+01:00`);
      if (!(at > new Date())) throw new Problem("That time has passed. Pick a later one.");
      await requestJson(`${endpoint}/reminders`, { method: "POST", body: { scheduledAt: at.toISOString(), installmentId: part || undefined } });
      return `Set for ${showTime(at, true)}.`;
    });
    if (saved) onClose();
  };
  return (
    <Drawer
      title="Add a reminder"
      onClose={onClose}
      onSubmit={save}
      problem={problem}
      foot={
        <>
          <button type="button" className="light" onClick={onClose}>
            Not now
          </button>
          <button className="button" disabled={busy}>
            Set reminder
          </button>
        </>
      }
    >
      {parts.length > 0 && (
        <Choice label="Remind them about" value={part} onChange={(event) => setPart(event.target.value)}>
          {parts.map(({ id, title, left }) => (
            <option key={id} value={id}>
              {title}, {show(left)}
            </option>
          ))}
          <option value="">The full balance, {show(invoice.details.balance)}</option>
        </Choice>
      )}
      <div className="fields">
        <Text label="Day" type="date" required min={today()} value={date} onChange={(event) => setDate(event.target.value)} />
        <Text label="Time" type="time" required value={time} onChange={(event) => setTime(event.target.value)} />
      </div>
      <p className="soft">We’ll email {invoice.email}. If they pay before then, it won’t go out.</p>
    </Drawer>
  );
}

function MessageForm({ invoice, endpoint, onClose }: { invoice: Document; endpoint: string; onClose: () => void }) {
  const { busy, problem, run } = useChange();
  const [message, setMessage] = useState(invoice.details.message ?? "");
  const save = async () => {
    const saved = await run(async () => {
      await requestJson(`${endpoint}/message`, { method: "PATCH", body: { message: message.trim() || null } });
      return "Your client sees the new message now.";
    });
    if (saved) onClose();
  };
  return (
    <Drawer
      title="Your message"
      onClose={onClose}
      onSubmit={save}
      problem={problem}
      foot={
        <>
          <button type="button" className="light" onClick={onClose}>
            Not now
          </button>
          <button className="button" disabled={busy}>
            Save message
          </button>
        </>
      }
    >
      <Area
        label="Message"
        rows={4}
        maxLength={500}
        hint={`${message.length} of 500 letters`}
        placeholder="Thank you for choosing us."
        value={message}
        onChange={(event) => setMessage(event.target.value)}
      />
      <p className="soft">
        This is the only part of a shared {invoice.details.type === "QUOTE" ? "quote" : "invoice"} you can change. Your client can see that it was edited, and
        what it said before.
      </p>
      {invoice.edits.length > 0 && (
        <div className="stack" style={{ gap: 14 }}>
          <h3>Before</h3>
          <ul className="list">
            {invoice.edits.map(({ revision, previousMessage, editedAt, editedBy }) => (
              <li key={revision}>
                <span>
                  <b>{previousMessage ? `“${previousMessage}”` : "No message"}</b>
                  <small>
                    {editedBy.name ? `${editedBy.name.split(" ")[0]}, ` : ""}
                    {showMoment(editedAt, true)}
                  </small>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Drawer>
  );
}
