"use client";

import { useRef, useState } from "react";
import { Day } from "@/components/dash/day";
import { Alert, Amount, Choice, Confirm, Drawer, Moment, Problem, Text, useChange } from "@/components/dash/kit";
import { RequestError, requestJson } from "@/lib/client-api";
import type { Document } from "@/lib/dash/data";
import { methods, money, readAmount, showMoment, today } from "@/lib/dash/display";

type Transfer = Document["transfers"][number];
type Body = {
  requestId: string;
  amount: string;
  method: string;
  paidAt: string;
  transferReference?: string;
  bankTransactionReference?: string;
  separatePayment?: boolean;
};
type Question = { body: Body; reference?: string; paidAt?: string | null };

/** The form asks for a day. Today uses the current time because the server refuses times that haven't come yet. */
const paidAtFrom = (date: string) => (date === today() ? new Date().toISOString() : `${date}T12:00:00+01:00`);

/** Recording money that came in: the transfers waiting for an answer, and the forms that open over the page. */
export function usePayments({ endpoint, invoice, canManage }: { endpoint: string; invoice: Document; canManage: boolean }) {
  const { details, client, transfers } = invoice;
  const { busy, problem, run, setProblem } = useChange();
  const [form, setForm] = useState<Transfer | "other">();
  const [question, setQuestion] = useState<Question>();
  const [missing, setMissing] = useState<Transfer>();
  const [done, setDone] = useState<{ amount: string; receiptId?: string | null; left: string }>();
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("TRANSFER");
  const [date, setDate] = useState(today);
  const [reference, setReference] = useState("");
  // Trying the same form again reuses its ID, so a lost answer can't record a second payment.
  const requestId = useRef("");

  const show = (value: string | bigint) => money(value, details.currency);
  const balance = BigInt(details.balance);
  const edited =
    <Value,>(set: (value: Value) => void) =>
    (value: Value) => {
      requestId.current = "";
      set(value);
    };
  const open = (which: Transfer | "other") => {
    requestId.current = "";
    setProblem("");
    setQuestion(undefined);
    setAmount("");
    setReference("");
    setMethod("TRANSFER");
    setDate(today());
    setForm(which);
  };
  const close = () => {
    setForm(undefined);
    setQuestion(undefined);
  };

  async function send(body: Body) {
    try {
      const { receiptId, balance: left } = await requestJson<{ receiptId?: string | null; balance?: string }>(endpoint, { method: "POST", body });
      close();
      setDone({ amount: body.amount, receiptId, left: left ?? (balance > BigInt(body.amount) ? balance - BigInt(body.amount) : 0n).toString() });
    } catch (error) {
      const reply = error instanceof RequestError ? (error.body as { code?: string; match?: Omit<Question, "body"> } | null) : null;
      if (reply?.code !== "POSSIBLE_DUPLICATE") throw error;
      setQuestion({ body, reference: reply.match?.reference, paidAt: reply.match?.paidAt });
    }
  }
  const review = async (transferReference: string, samePayment: boolean) => {
    await requestJson(`${endpoint}/review`, { method: "POST", body: { transferReference, samePayment } });
    close();
    return samePayment ? "Matched. The balance stays the same." : "Recorded as a second payment.";
  };

  const neverCame = async (transfer: Transfer) => {
    const told = await run(async () => {
      await requestJson(`${endpoint}/missing`, { method: "POST", body: { transferReference: transfer.reference } });
      return "Noted. It isn’t waiting any more.";
    });
    if (told) setMissing(undefined);
  };

  const submit = () =>
    run(async () => {
      const transfer = form === "other" ? undefined : form;
      const typed = transfer?.amount ?? readAmount(amount)?.toString();
      if (!typed || typed === "0") throw new Problem("Enter the amount you received, like 75,000.");
      if (BigInt(typed) > balance) throw new Problem(`They only owe ${show(balance)}.`);
      if (reference.trim() && reference.trim().length < 6) throw new Problem("The bank reference is at least 6 letters or numbers. You can also leave it out.");
      requestId.current ||= crypto.randomUUID();
      await send({
        requestId: requestId.current,
        amount: typed,
        method: transfer ? "TRANSFER" : method,
        paidAt: paidAtFrom(date),
        transferReference: transfer?.reference,
        bankTransactionReference: transfer && reference.trim() ? reference.trim() : undefined,
      });
    });
  const answer = ({ body, reference: found, paidAt }: Question, same: boolean) =>
    run(async () => {
      if (!same) return send({ ...body, separatePayment: true });
      // An open transfer is confirmed with this payment. A recorded one needs nothing new.
      if (found && !paidAt) return send({ ...body, transferReference: found, method: "TRANSFER" });
      if (found) return review(found, true);
      close();
      return "Nothing was added. You’ve already recorded that one.";
    });

  const held = transfers.filter(({ state }) => state === "REVIEW");
  const reported = transfers.filter(({ state }) => state === "REPORTED");
  const started = transfers.filter(({ state, amount: expected }) => state === "READY" && BigInt(expected) <= balance);
  const isHeld = held.some((transfer) => transfer.reference === question?.reference);
  const typed = readAmount(amount);

  const whichPayment = ({ reference }: Transfer) => (
    <>
      <button type="button" className="light" disabled={busy} onClick={() => run(() => review(reference, false))}>
        Second payment
      </button>
      <button type="button" className="button" disabled={busy} onClick={() => run(() => review(reference, true))}>
        Same payment
      </button>
    </>
  );
  const canConfirmIt = ({ amount: sent }: Transfer) => canManage && BigInt(sent) <= balance;
  const didItCome = (transfer: Transfer) => (
    <>
      <button type="button" className="light" onClick={() => (setProblem(""), setMissing(transfer))}>
        It never came
      </button>
      {canConfirmIt(transfer) && (
        <button type="button" className="button" onClick={() => open(transfer)}>
          Money received
        </button>
      )}
    </>
  );
  // A phone has the answer at the bottom of the screen when there is only one question. With more, each keeps its own buttons.
  const actions =
    canManage && held.length + reported.length === 1 && (held.length ? whichPayment(held[0]) : didItCome(reported[0]));

  const waiting = (held.length > 0 || reported.length > 0 || started.length > 0) && (
    <div className="asks">
      {held.map((transfer) => (
        <section className="ask" key={transfer.reference}>
          <div>
            <b>Is this the same {show(transfer.amount)}?</b>
            <small>
              We found this transfer in your bank.
              {transfer.recordedPaidAt && ` You’ve already recorded ${show(transfer.amount)} on ${showMoment(transfer.recordedPaidAt, true)}.`} Reference{" "}
              {transfer.reference}.
            </small>
          </div>
          {canManage && (
            <div className={actions ? "row moved" : "row"}>{whichPayment(transfer)}</div>
          )}
        </section>
      ))}
      {reported.map((transfer) => {
        const canConfirm = canConfirmIt(transfer);
        const tooMuch = BigInt(transfer.amount) > balance;
        return (
          <section className="ask" key={transfer.reference}>
            <div>
              <b>{canConfirm ? `Did this ${show(transfer.amount)} come in?` : `${client.name} says they sent ${show(transfer.amount)}`}</b>
              <small>
                {canConfirm ? `${client.name} says they sent it to ${transfer.bank}.` : `To ${transfer.bank}.`} Reference {transfer.reference}.
                {tooMuch && " This is more than what’s left to pay. Check your bank for an extra payment."}
              </small>
            </div>
            {canManage && <div className={actions ? "row moved" : "row"}>{didItCome(transfer)}</div>}
          </section>
        );
      })}
      {started.map((transfer) => (
        <section className="ask plain" key={transfer.reference}>
          <div>
            <b>{client.name} opened your bank details</b>
            <small>
              To pay {show(transfer.amount)}. Reference {transfer.reference}.
            </small>
          </div>
          {canManage && (
            <button type="button" className="light" onClick={() => open(transfer)}>
              It came in
            </button>
          )}
        </section>
      ))}
      {!form && !missing && <Alert>{problem}</Alert>}
    </div>
  );

  const dialogs = (
    <>
      {form && !question && (
        <Drawer
          title={form === "other" ? "Record a payment" : "Did it land?"}
          onClose={close}
          onSubmit={submit}
          problem={problem}
          foot={
            <>
              <button type="button" className="light" onClick={close}>
                Not yet
              </button>
              <button className="button" disabled={busy}>
                {form === "other" ? "Record payment" : "Yes, I have it"}
              </button>
            </>
          }
        >
          {form === "other" ? (
            <>
              <p className="soft">For cash, or a transfer sent without a Majemu reference.</p>
              <Amount
                label="Amount received"
                required
                autoFocus
                placeholder={money(balance).slice(1)}
                value={amount}
                onValue={(value) => value !== amount && edited(setAmount)(value)}
              />
              <Choice label="How they paid" value={method} onChange={(event) => edited(setMethod)(event.target.value)}>
                {["TRANSFER", "CASH", "CARD"].map((name) => (
                  <option key={name} value={name}>
                    {methods[name]}
                  </option>
                ))}
              </Choice>
            </>
          ) : (
            <div className="card black">
              <p>Look for this in {form.bank}</p>
              <p className="big" style={{ fontSize: 46 }}>
                {show(form.amount)}
              </p>
              <small>Reference {form.reference}</small>
            </div>
          )}
          <Day label="Date received" required max={today()} value={date} onChange={(event) => edited(setDate)(event.target.value)} />
          {form !== "other" && (
            <Text
              label="Bank transaction reference (optional)"
              maxLength={120}
              autoComplete="off"
              placeholder="From your bank alert"
              value={reference}
              onChange={(event) => edited(setReference)(event.target.value)}
            />
          )}
          {form === "other" && typed ? (
            <p>
              {typed > balance
                ? `They only owe ${show(balance)}.`
                : typed === balance
                  ? "That settles it in full."
                  : `${show(balance - typed)} will be left after this.`}
            </p>
          ) : (
            form !== "other" && <p className="soft">Only confirm once you’ve seen it in your bank.</p>
          )}
        </Drawer>
      )}
      {missing && (
        <Confirm title={`No ${show(missing.amount)} in your bank?`} yes="It never came" no="Look again" busy={busy} problem={problem} onClose={() => (setProblem(""), setMissing(undefined))} onYes={() => neverCame(missing)}>
          {client.name} will see on the invoice that it hasn’t reached you, and can tell you again once it’s sent. If it turns up late, you can still record it.
        </Confirm>
      )}
      {question && (
        <Drawer
          title="Is this the same money?"
          onClose={close}
          problem={problem}
          foot={
            isHeld ? (
              <button type="button" className="button" onClick={close}>
                Show me
              </button>
            ) : (
              <>
                <button type="button" className="light" disabled={busy} onClick={() => answer(question, false)}>
                  Second payment
                </button>
                <button type="button" className="button" disabled={busy} onClick={() => answer(question, true)}>
                  Same payment
                </button>
              </>
            )
          }
        >
          <p>
            {isHeld
              ? "Our bank check already found a transfer for this amount. Answer that one on the invoice first."
              : "There’s already a transfer for this amount, and we don’t want to count it twice."}
          </p>
          <div className="card">
            <small>You’re recording</small>
            <p className="big">{show(question.body.amount)}</p>
            <small>
              {methods[question.body.method]}, {showMoment(question.body.paidAt, true)}
            </small>
          </div>
          <div className="card">
            <small>{question.paidAt ? "You already have" : `${client.name} has open`}</small>
            <p className="big">{show(question.body.amount)}</p>
            <small>{[question.reference, question.paidAt && showMoment(question.paidAt, true)].filter(Boolean).join(", ")}</small>
          </div>
        </Drawer>
      )}
      {done && (
        <Moment picture="coin" small={`${details.number}, ${client.name}`} title={`${show(done.amount)} is in.`} onClose={() => setDone(undefined)}>
          <div className="black">
            <div className="meter" style={{ height: 22 }}>
              <i className="full" style={{ flex: Number(BigInt(details.total) - BigInt(done.left)) }} />
              {done.left !== "0" && <i style={{ flex: Number(done.left) }} />}
            </div>
          </div>
          <p>
            {done.left === "0" ? "That’s all of it." : `${show(done.left)} is left.`}
            {details.receiptChannels.includes("EMAIL") && invoice.email && ` The receipt is on its way to ${client.name}.`}
          </p>
          <div className="row">
            <button type="button" className="light" onClick={() => setDone(undefined)}>
              Back to invoice
            </button>
            {done.receiptId && (
              <a className="button" href={`${invoice.path}/receipts/${done.receiptId}`} target="_blank" rel="noreferrer">
                Open receipt
              </a>
            )}
          </div>
        </Moment>
      )}
    </>
  );

  return { waiting, actions, asking: held.length > 0 || reported.length > 0, dialogs, record: () => open("other") };
}
