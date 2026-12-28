"use client";

import { useRef, useState } from "react";
import { Day } from "@/components/dash/day";
import { Amount, Area, Choice, Drawer, Problem, Text, useChange } from "@/components/dash/kit";
import { requestJson } from "@/lib/client-api";
import { readAmount, today, typedAmount } from "@/lib/dash/display";

export type ExpenseValues = { id: string; amount: string; incurredOn: Date; vendor: string; category: string; notes: string | null; invoiceId: string | null };
export type InvoiceChoice = { id: string; name: string };

const receiptTypes = ["application/pdf", "image/jpeg", "image/png"];

/** The file goes up as it is, without a form around it. */
export async function sendReceipt(base: string, expenseId: string, file: File) {
  if (!receiptTypes.includes(file.type)) throw new Problem("The receipt has to be a PDF, JPEG or PNG.");
  if (file.size > 5 * 1024 * 1024) throw new Problem("That file is over 5 MB. Try a smaller one.");
  const response = await fetch(`${base}/expenses/${expenseId}/receipt`, { method: "PUT", headers: { "Content-Type": file.type }, body: file });
  if (!response.ok) throw new Problem((await response.json().catch(() => null))?.message ?? "The receipt didn’t go through. Try again.");
}

export function ExpenseForm({
  base,
  invoices,
  invoiceId,
  expense,
  canAttach,
  onClose,
}: {
  base: string;
  invoices: InvoiceChoice[];
  invoiceId?: string;
  expense?: ExpenseValues;
  canAttach: boolean;
  onClose: () => void;
}) {
  const { busy, problem, run } = useChange();
  const [amount, setAmount] = useState(expense ? typedAmount(expense.amount) : "");
  const [file, setFile] = useState<File>();
  // Once it is saved, trying again changes the same expense, for example when only the receipt failed.
  const saved = useRef(expense?.id);
  const requestKey = useRef("");

  const save = async (form: HTMLFormElement) => {
    const data = new FormData(form);
    const done = await run(async () => {
      const spent = readAmount(amount);
      if (!spent) throw new Problem("Enter what you spent, like 65,000.");
      const body = {
        amount: spent.toString(),
        incurredOn: data.get("incurredOn"),
        vendor: data.get("vendor"),
        category: data.get("category"),
        notes: String(data.get("notes")).trim() || null,
        invoiceId: data.get("invoiceId") || null,
      };
      if (saved.current) await requestJson(`${base}/expenses/${saved.current}`, { method: "PUT", body });
      else {
        requestKey.current ||= crypto.randomUUID();
        const { expense: created } = await requestJson<{ expense: { id: string } }>(`${base}/expenses`, {
          method: "POST",
          body,
          headers: { "Idempotency-Key": requestKey.current },
        });
        if (canAttach) saved.current = created.id;
      }
      if (file && saved.current) await sendReceipt(base, saved.current, file);
      return "Expense saved.";
    });
    if (done) onClose();
  };

  return (
    <Drawer
      title={expense ? "Edit expense" : "Add an expense"}
      onClose={onClose}
      onSubmit={(event) => save(event.currentTarget)}
      problem={problem}
      foot={
        <>
          <button type="button" className="light" onClick={onClose}>
            Not now
          </button>
          <button className="button" disabled={busy}>
            Save expense
          </button>
        </>
      }
    >
      {/* Changed details are a new request, so they need a new key. */}
      <div className="stack" onChange={() => (requestKey.current = "")}>
        <Amount label="Amount" required placeholder="65,000" value={amount} onValue={setAmount} />
        <div className="fields">
          <Day
            label="Date"
            name="incurredOn"
            required
            defaultValue={expense ? new Date(expense.incurredOn).toISOString().slice(0, 10) : today()}
          />
          <Text label="Category" name="category" required maxLength={80} placeholder="Photography" defaultValue={expense?.category} />
        </div>
        <Text label="Paid to" name="vendor" required maxLength={120} placeholder="Tunde, photographer" defaultValue={expense?.vendor} />
        <Choice label="For an invoice? (optional)" name="invoiceId" defaultValue={expense?.invoiceId ?? invoiceId ?? ""}>
          <option value="">No</option>
          {invoices.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </Choice>
        <Area label="Notes (optional)" name="notes" rows={2} maxLength={2000} placeholder="What it was for" defaultValue={expense?.notes ?? ""} />
      </div>
      {canAttach && !expense && (
        <label className="card drop">
          <b>{file ? file.name : "Add the receipt"}</b>
          <small>{file ? "Tap to pick another file" : "PDF, JPEG or PNG, up to 5 MB"}</small>
          <input className="unseen" type="file" accept={receiptTypes.join(",")} onChange={(event) => setFile(event.target.files?.[0])} />
        </label>
      )}
    </Drawer>
  );
}
