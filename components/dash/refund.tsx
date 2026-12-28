"use client";

import { useRef, useState } from "react";
import { Day } from "@/components/dash/day";
import { Amount, Drawer, Problem, Text, useChange } from "@/components/dash/kit";
import { requestJson } from "@/lib/client-api";
import type { Document } from "@/lib/dash/data";
import { money, readAmount, showMoment, today, typedAmount } from "@/lib/dash/display";

export type Payment = Document["payments"][number];
export const refundable = ({ status, amount, refunded }: Payment) => (status === "SUCCESS" ? BigInt(amount) - BigInt(refunded) : 0n);

/** Records money the business has sent back. It opens with all that's left of the payment. */
export function RefundForm({ invoice, payment, endpoint, onClose }: { invoice: Document; payment: Payment; endpoint: string; onClose: () => void }) {
  const { details, client } = invoice;
  const { busy, problem, run } = useChange();
  const most = refundable(payment);
  const [amount, setAmount] = useState(typedAmount(most));
  const [date, setDate] = useState(today);
  // Trying the same form again reuses its ID, so a lost answer can't record a second refund.
  const requestId = useRef("");
  const show = (value: string | bigint) => money(value, details.currency);
  const typed = readAmount(amount);
  const paidOn = payment.paidAt ? new Date(new Date(payment.paidAt).getTime() + 60 * 60_000).toISOString().slice(0, 10) : undefined;

  const save = async (form: HTMLFormElement) => {
    const reason = String(new FormData(form).get("reason")).trim();
    const saved = await run(async () => {
      if (!typed) throw new Problem("Enter the amount you sent back, like 75,000.");
      if (typed > most) throw new Problem(`Only ${show(most)} of this payment is left to send back.`);
      requestId.current ||= crypto.randomUUID();
      await requestJson(`${endpoint}/refunds`, {
        method: "POST",
        body: {
          requestId: requestId.current,
          paymentId: payment.id,
          amount: typed.toString(),
          refundedAt: date === today() ? new Date().toISOString() : `${date}T12:00:00+01:00`,
          reason: reason || undefined,
        },
      });
      return `${show(typed)} sent back to ${client.name}. Recorded.`;
    });
    if (saved) onClose();
  };

  return (
    <Drawer
      title="Record a refund"
      onClose={onClose}
      onSubmit={(event) => save(event.currentTarget)}
      problem={problem}
      foot={
        <>
          <button type="button" className="light" onClick={onClose}>
            Not now
          </button>
          <button className="button" disabled={busy}>
            Record refund
          </button>
        </>
      }
    >
      <div className="card black">
        <p>{client.name} paid you</p>
        <p className="big" style={{ fontSize: 46 }}>
          {show(payment.amount)}
        </p>
        <small>
          {payment.paidAt && showMoment(payment.paidAt, true)}
          {payment.refunded !== "0" && `. You’ve sent ${show(payment.refunded)} back`}
        </small>
      </div>
      <p className="soft">Send the money from your bank app first. Majemu can’t move it, this only keeps your records right.</p>
      <Amount
        label="Amount you sent back"
        required
        value={amount}
        onValue={(value) => {
          if (value === amount) return;
          requestId.current = "";
          setAmount(value);
        }}
      />
      <Day
        label="Date you sent it"
        required
        min={paidOn}
        max={today()}
        value={date}
        onChange={(event) => {
          requestId.current = "";
          setDate(event.target.value);
        }}
      />
      <Text label="Why (optional)" name="reason" maxLength={200} placeholder="The job was cancelled" hint="Only you and your team see this." />
      <p>
        {details.status === "PAID" ? "The invoice stays paid" : `${client.name} still owes ${show(details.balance)} on this invoice`}, and the refund counts as money out. You
        can’t undo it, so check the amount.
      </p>
    </Drawer>
  );
}
