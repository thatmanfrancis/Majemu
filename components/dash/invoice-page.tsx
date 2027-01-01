"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Day } from "@/components/dash/day";
import { ExpenseForm } from "@/components/dash/expense-form";
import { ActBar, Alert, Area, BigAmount, Choice, Confirm, Drawer, Moment, PageHead, Problem, Status, Text, useChange } from "@/components/dash/kit";
import { Icon } from "@/components/dash/icons";
import { usePayments } from "@/components/dash/payments";
import { Paper } from "@/components/dash/paper";
import { RefundForm, refundable, type Payment } from "@/components/dash/refund";
import { SendBox, SendWays } from "@/components/dash/send";
import { requestJson } from "@/lib/client-api";
import type { Document } from "@/lib/dash/data";
import { count, dayAfter, methods, money, showDay, showMoment, showTime, today } from "@/lib/dash/display";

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
  const router = useRouter();
  const { busy, problem, run, setProblem } = useChange();
  const [refunding, setRefunding] = useState<Payment>();
  const [open, setOpen] = useState<"reminder" | "message" | "cancel" | "expense" | "send">();
  const endpoint = `${base}/invoices/${details.id}`;
  const payments = usePayments({ endpoint: `${endpoint}/payments`, invoice, canManage });
  const show = (amount: string | bigint) => money(amount, details.currency);

  const quote = details.type === "QUOTE";
  const thing = quote ? "quote" : "invoice";
  const waiting = details.status === "SENT" || details.status === "PART_PAID";
  const live = waiting || details.status === "PAID";
  const next = quote
    ? invoice.made
      ? { name: "See the invoice", href: `/desk/invoices/${invoice.made.id}` }
      : invoice.state === "ENDED"
        ? { name: "Quote again", href: `/desk/invoices/new?type=quote&from=${details.id}` }
        : { name: "Turn into an invoice", href: `/desk/invoices/new?from=${details.id}` }
    : undefined;
  const home = `/desk/invoices/${details.id}`;
  const close = () => setOpen(undefined);
  const start = (which: typeof open) => {
    setProblem("");
    setOpen(which);
  };
  const sending = { invoice, endpoint, canManage, seller: seller.name };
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

  const paidSoFar = `${show(details.amountPaid)} of ${show(details.total)} paid`;
  const dueLine = invoice.late
    ? `${count(invoice.late, "day")} late. It was due ${showDay(invoice.due!, true)}.`
    : invoice.due
      ? `Due ${showDay(invoice.due, true)}.`
      : "No due date.";
  const heading = quote ? "Your price" : waiting ? "Still owed" : details.status === "PAID" ? "Paid in full" : "Total";
  const line =
    details.status === "VOID"
      ? "Cancelled. The link no longer works."
      : details.status === "DRAFT"
        ? "Not sent yet."
        : quote && invoice.state !== "SENT"
          ? [
              invoice.acceptedAt && `${client.name} said yes on ${showMoment(invoice.acceptedAt, true)}.`,
              invoice.made
                ? `You made invoice ${invoice.made.number} from it.`
                : invoice.state === "ENDED"
                  ? `This price ended on ${showDay(details.dueDate!, true)}, without an answer.`
                  : "Turn it into an invoice to get paid.",
            ]
              .filter(Boolean)
              .join(" ")
        : quote
          ? details.dueDate
            ? `Good until ${showDay(details.dueDate, true)}.`
            : "No end date."
          : details.status === "PAID"
            ? "Nothing left to pay."
            : details.status === "PART_PAID"
              ? // A part that isn’t released has no due date yet.
                `${paidSoFar}.${invoice.due ? ` ${dueLine}` : ""}`
              : dueLine;

  return (
    <>
      <PageHead
        title={client.name}
        mark={<Status status={invoice.state} late={invoice.late > 0} />}
        here={details.number}
        lead={`${details.number}, ${invoice.sentAt ? `sent ${showMoment(invoice.sentAt, true)}` : "not sent yet"}${invoice.monthly ? ", monthly" : ""}`}
        back={quote ? { name: "Quotes", href: "/desk/quotes" } : { name: "Invoices", href: "/desk/invoices" }}
      >
        {live && (
          <>
            <button type="button" className="light" onClick={() => start("send")}>
              <Icon name="send" />
              Send
            </button>
            <a className="light" href={path} target="_blank" rel="noreferrer">
              <Icon name="open" />
              Open {thing}
            </a>
          </>
        )}
        {canManage && next && live && (
          <Link className="button moved" href={next.href}>
            {next.name}
          </Link>
        )}
        {canManage && !quote && waiting && (
          // One black button at a time: a transfer waiting for an answer comes first.
          <button type="button" className={payments.asking ? "light" : "button moved"} onClick={payments.record}>
            Record a payment
          </button>
        )}
      </PageHead>

      {payments.waiting}

      <div className="pair loose">
        <div className="stack">
          <section className="panel black still">
            <div>
              <p>{heading}</p>
              <BigAmount>{show(waiting && !quote ? details.balance : details.total)}</BigAmount>
              <p>{line}</p>
            </div>
            {!quote && details.status !== "VOID" && <PartsBar invoice={invoice} />}
            {parts.length > 0 && (
              <ul className="rows full" aria-label="Parts">
                {parts.map((part) => (
                  <li key={part.id}>
                    <span>
                      <b>
                        {part.title}, {part.share}%
                      </b>
                      <small>{partState(part)}</small>
                    </span>
                    <span className="end">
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
            )}
            {!open && <Alert>{problem}</Alert>}
          </section>
          {!quote && (
            <section className="panel">
              <h2>Payments</h2>
              {invoice.payments.length ? (
                <ul className="rows full paid">
                  {invoice.payments.map((payment) => (
                    <li key={payment.id}>
                      <span>
                        <b>{methods[payment.method]}</b>
                        <small>
                          {payment.paidAt ? showMoment(payment.paidAt, true) : payment.status === "PENDING" ? "Not confirmed yet" : "Didn’t go through"}
                          {payment.confirmedBy === "BANK_FEED" && ", found in your bank"}
                        </small>
                        {payment.refunds.map(({ id, amount, completedAt, reason }) => (
                          <small className="strong" key={id}>
                            {show(amount)} sent back{completedAt && ` on ${showMoment(completedAt, true)}`}
                            {reason && `. ${reason}`}
                          </small>
                        ))}
                      </span>
                      <span className="end">
                        <span className="number">{show(payment.amount)}</span>
                        {payment.receiptPath && (
                          <a className="link" href={payment.receiptPath} target="_blank" rel="noreferrer">
                            Receipt
                          </a>
                        )}
                        {canManage && refundable(payment) > 0n && (
                          <button type="button" className="link" onClick={() => setRefunding(payment)}>
                            Refund
                          </button>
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
          {!quote && waiting && (
            <section className="panel">
              <div className="apart">
                <h2>Reminders</h2>
                {canManage && invoice.email && (
                  <button type="button" className="link" onClick={() => start("reminder")}>
                    Add one
                  </button>
                )}
              </div>
              {invoice.reminders.length ? (
                <ul className="rows full">
                  {invoice.reminders.map((reminder) => (
                    <li key={reminder.id}>
                      <span>
                        <b>{showTime(reminder.scheduledAt, true)}</b>
                        <small>{reminder.installment ? `${reminder.installment.title}, by email` : "By email"}</small>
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
          {canManage && !quote && details.status !== "VOID" && (
            <section className="panel">
              <div className="apart">
                <h2>What it cost you</h2>
                <button type="button" className="link" onClick={() => start("expense")}>
                  Add
                </button>
              </div>
              {invoice.expenses.length ? (
                <ul className="rows full">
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
            <section className="panel">
              <h2>Private notes</h2>
              <p style={{ whiteSpace: "pre-line" }}>{details.notes}</p>
            </section>
          )}
        </div>

        <div className="stack">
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
                {invoice.state === "ENDED" && (
                  <Link className="link" href={`/desk/invoices/new?from=${details.id}`}>
                    Turn into an invoice
                  </Link>
                )}
                {(details.status === "SENT" || (details.status === "PART_PAID" && invoice.payments.every((payment) => refundable(payment) === 0n))) && (
                  <button type="button" className="link" onClick={() => start("cancel")}>
                    Cancel {thing}
                  </button>
                )}
              </div>
            )}
          </section>
          {live && (
            <section className="panel">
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
          <section className="panel">
            <h2>What happened</h2>
            {invoice.mails.length > 0 && (
              <ul className="rows full">
                {invoice.mails.map(({ id, recipient, status, at }) => (
                  <li key={id}>
                    <span>
                      <b>{{ SENT: "Emailed", PENDING: "Email on its way", FAILED: "Email didn’t go", CANCELED: "Email stopped" }[status]}</b>
                      <small>
                        {recipient}, {showTime(at, true)}
                      </small>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <ol className="time joined">
              {invoice.events.map(({ id, type, createdAt, amount }) => {
                const paid = amount ? `${show(amount)} paid` : "Paid";
                const title = {
                  CREATED: "Draft created",
                  SENT: "Shared",
                  QUOTE_ACCEPTED: `${client.name} said yes to your price`,
                  VIEWED: `First opened by ${client.name}`,
                  TRANSFER_REPORTED: `${client.name} said they sent ${amount ? show(amount) : "a transfer"}`,
                  TRANSFER_NOT_FOUND: `You said ${amount ? show(amount) : "the transfer"} never came`,
                  PART_PAID: paid,
                  PAID: `${paid}, in full`,
                  REMINDER: "Reminder sent by email",
                  INSTALLMENT_RELEASED: "Part released",
                  REFUNDED: amount ? `You sent ${show(amount)} back` : "Refunded",
                }[type];
                return (
                  <li key={id} className={["VIEWED", "QUOTE_ACCEPTED", "TRANSFER_REPORTED", "PAID", "PART_PAID"].includes(type) ? "strong" : undefined}>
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
      </div>

      {canManage && next && live && (
        <ActBar>
          <Link className="button" href={next.href}>
            {next.name}
          </Link>
        </ActBar>
      )}
      {canManage && waiting && !quote && (payments.actions || !payments.asking) && (
        <ActBar>
          {payments.actions || (
            <button type="button" className="button" onClick={payments.record}>
              Record a payment
            </button>
          )}
        </ActBar>
      )}
      {payments.dialogs}
      {refunding && <RefundForm invoice={invoice} payment={refunding} endpoint={endpoint} onClose={() => setRefunding(undefined)} />}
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
      {open === "send" && <SendBox {...sending} onClose={close} />}
      {shared && live && (
        <Moment picture="mail" small={`${details.number} for ${client.name}`} title="Ready. Send it." onClose={() => router.replace(home)}>
          <SendWays {...sending} />
          <p>
            Your client doesn’t need an account.{" "}
            {nextReminders.length === 1
              ? `We’ll remind them on ${showMoment(nextReminders[0].scheduledAt, true)}.`
              : nextReminders.length > 1 && `We’ll remind them ${nextReminders.length} times, starting ${showMoment(nextReminders[0].scheduledAt, true)}.`}
          </p>
          <Link className="link" href={home} replace>
            Go to the {thing}
          </Link>
        </Moment>
      )}
    </>
  );
}

function partState({ left, amount, dueDate, held }: Document["parts"][number]) {
  if (left === "0") return "Paid";
  if (held) return "Not released yet";
  if (left !== amount) return "Part paid";
  return dueDate ? `Due ${showDay(dueDate)}` : "No due date";
}

/** Paid parts are white, the next ones are striped, and the ones being held are empty. */
function PartsBar({ invoice: { details, parts } }: { invoice: Document }) {
  const rows = parts.length
    ? parts.map(({ amount, left, held }) => ({ paid: BigInt(amount) - BigInt(left), left: BigInt(left), held }))
    : [{ paid: BigInt(details.amountPaid), left: BigInt(details.balance), held: false }];
  const paid = details.total === "0" ? 100 : Math.round((Number(details.amountPaid) / Number(details.total)) * 100);
  return (
    <div className="meter" role="img" aria-label={`${paid}% paid`}>
      {rows.flatMap((row, index) => [
        row.paid > 0n && <i key={`${index}-paid`} className="full" style={{ flex: Number(row.paid) }} />,
        row.left > 0n && <i key={`${index}-left`} className={row.held ? undefined : "half"} style={{ flex: Number(row.left) }} />,
      ])}
    </div>
  );
}

/** When a client is likely to be awake. */
const hours = Array.from({ length: 15 }, (_, index) => index + 7);

function ReminderForm({ invoice, endpoint, onClose }: { invoice: Document; endpoint: string; onClose: () => void }) {
  const { busy, problem, run } = useChange();
  const parts = invoice.parts.filter(({ left }) => left !== "0");
  const [part, setPart] = useState(parts.find(({ held }) => !held)?.id ?? "");
  // Nine in the morning may have passed already.
  const [date, setDate] = useState(() => dayAfter(today()));
  const [time, setTime] = useState("09:00");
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
        <Day label="Day" required min={today()} value={date} onChange={(event) => setDate(event.target.value)} />
        <Choice label="Time" value={time} onChange={(event) => setTime(event.target.value)}>
          {hours.map((hour) => (
            <option key={hour} value={`${String(hour).padStart(2, "0")}:00`}>
              {hour % 12 || 12} {hour < 12 ? "AM" : "PM"}
            </option>
          ))}
        </Choice>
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
