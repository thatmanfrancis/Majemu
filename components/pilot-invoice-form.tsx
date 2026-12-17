"use client";

import { useRef, useState, type FormEvent } from "react";
import { calculateInvoiceAmounts, calculateLineTotal, splitInvoiceTotal } from "@/lib/invoice-calculations";
import { formatMinorUnits } from "@/lib/format-money";

type Line = { id: number; description: string; qty: string; price: string };
type Installment = { id: number; title: string; percent: string; dueDate: string; requiresRelease: boolean };

const firstLine: Line = { id: 0, description: "", qty: "1", price: "" };

function hundredths(value: string) {
  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}

export function PilotInvoiceForm({ clients, currency, taxPct, busy, onSave }: {
  clients: { id: string; name: string }[];
  currency: string;
  taxPct: string;
  busy: boolean;
  onSave: (draft: object, reset: () => void) => void;
}) {
  const nextId = useRef(1);
  const [lines, setLines] = useState<Line[]>([firstLine]);
  const [installments, setInstallments] = useState<Installment[]>([]);
  const [discountType, setDiscountType] = useState<"amount" | "percent">("amount");
  const [discountInput, setDiscountInput] = useState("");
  const [error, setError] = useState("");

  const discountValue = hundredths(discountInput || "0");
  const lineAmounts = lines.map((line) => {
    const price = hundredths(line.price);
    return price !== null && /^\d{1,7}(?:\.\d{1,4})?$/.test(line.qty) && Number(line.qty) > 0
      ? calculateLineTotal(price, line.qty) : null;
  });
  const shares = installments.map((row) => {
    const share = hundredths(row.percent);
    return share !== null && share > 0n && share <= 10_000n ? Number(share) : null;
  });
  const allShares = shares.every((share) => share !== null);
  const shareSum = shares.reduce<number>((sum, share) => sum + (share ?? 0), 0);
  const discountValid = discountValue !== null && (discountType === "amount" || discountValue <= 10_000n);
  let preview: ReturnType<typeof calculateInvoiceAmounts> | null = null;
  if (discountValid && lineAmounts.every((amount) => amount !== null)) {
    try {
      preview = calculateInvoiceAmounts(
        lineAmounts.map((lineTotal) => ({ lineTotal, taxPct })),
        discountType === "amount" ? discountValue : 0n,
        discountType === "percent" ? Number(discountValue) : undefined,
      );
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
    }
  }
  const amounts = preview && allShares && shareSum === 10_000
    ? splitInvoiceTotal(preview.total, shares) : [];
  const money = (amount: bigint) => formatMinorUnits(amount.toString(), currency);

  function updateLine(id: number, changes: Partial<Line>) {
    setLines((current) => current.map((line) => line.id === id ? { ...line, ...changes } : line));
  }

  function updateInstallment(id: number, changes: Partial<Installment>) {
    setInstallments((current) => current.map((row) => row.id === id ? { ...row, ...changes } : row));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setError("");
    if (!preview || discountValue === null) {
      setError("Check the quantities, prices, and discount. The discount must fit within the subtotal.");
      return;
    }
    if (installments.length && (!allShares || shareSum !== 10_000 || amounts.some((amount) => amount <= 0n))) {
      setError("Each installment needs a positive amount and the percentages must add up to 100%.");
      return;
    }

    onSave({
      clientId: data.get("clientId"), issueDate: data.get("issueDate"), dueDate: data.get("dueDate") || null,
      message: data.get("message") || null, terms: data.get("terms") || null,
      ...(discountType === "percent" ? { discountBasisPoints: Number(discountValue) } : { discount: discountValue.toString() }),
      items: lines.map(({ description, qty, price }) => ({ description, qty, unitPrice: hundredths(price)!.toString() })),
      installments: installments.map(({ title, dueDate, requiresRelease }, index) => ({
        title, basisPoints: shares[index], dueDate: dueDate || undefined, requiresRelease,
      })),
      notifyOnFirstView: data.has("notifyOnFirstView"),
      receiptChannels: data.has("emailReceipts") ? ["EMAIL"] : [],
    }, () => {
      form.reset();
      setLines([firstLine]);
      setInstallments([]);
      setDiscountInput("");
      setDiscountType("amount");
    });
  }

  return <form onSubmit={submit}>
    <p>Majemu assigns an invoice number when you save.</p>
    <label>Client<select name="clientId" required>{clients.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>
    <label>Issue date<input name="issueDate" type="date" required /></label>
    <label>Due date (optional)<input name="dueDate" type="date" /></label>
    {lines.map((line, index) => <fieldset key={line.id}>
      <legend>Item {index + 1}</legend>
      <label>Item or service<input required maxLength={500} value={line.description} onChange={(event) => updateLine(line.id, { description: event.target.value })} /></label>
      <label>Quantity<input required inputMode="decimal" value={line.qty} onChange={(event) => updateLine(line.id, { qty: event.target.value })} /></label>
      <label>Unit price ({currency})<input required inputMode="decimal" value={line.price} onChange={(event) => updateLine(line.id, { price: event.target.value })} /></label>
      {lineAmounts[index] !== null && <span>Line total {money(lineAmounts[index])}</span>}
      {lines.length > 1 && <button type="button" onClick={() => setLines((current) => current.filter((entry) => entry.id !== line.id))}>Remove item {index + 1}</button>}
    </fieldset>)}
    <button type="button" disabled={lines.length >= 100} onClick={() => setLines((current) => [...current, { ...firstLine, id: nextId.current++ }])}>Add item or service</button>
    <fieldset>
      <legend>Discount (optional)</legend>
      <label>Discount type<select value={discountType} onChange={(event) => {
        setDiscountType(event.target.value === "percent" ? "percent" : "amount"); setDiscountInput("");
      }}><option value="amount">Fixed amount</option><option value="percent">Percentage</option></select></label>
      <label>{discountType === "percent" ? "Discount (%)" : `Discount amount (${currency})`}<input inputMode="decimal" value={discountInput} onChange={(event) => setDiscountInput(event.target.value)} /></label>
    </fieldset>
    {preview && <dl aria-live="polite">
      <dt>Subtotal</dt><dd>{money(preview.subtotal)}</dd>
      {preview.discount > 0n && <><dt>Discount</dt><dd>−{money(preview.discount)}</dd></>}
      {preview.vatAmount > 0n && <><dt>VAT</dt><dd>{money(preview.vatAmount)}</dd></>}
      <dt>Total</dt><dd>{money(preview.total)}</dd>
    </dl>}
    {installments.map((row, index) => <fieldset key={row.id}>
      <legend>Installment {index + 1}</legend>
      <label>Label<input required maxLength={120} value={row.title} onChange={(event) => updateInstallment(row.id, { title: event.target.value })} /></label>
      <label>Percentage<input required inputMode="decimal" value={row.percent} onChange={(event) => updateInstallment(row.id, { percent: event.target.value })} /></label>
      <label>Due date (optional)<input type="date" value={row.dueDate} onChange={(event) => updateInstallment(row.id, { dueDate: event.target.value })} /></label>
      <label className="checkbox"><input type="checkbox" checked={row.requiresRelease} onChange={(event) => updateInstallment(row.id, { requiresRelease: event.target.checked })} />Release this installment manually</label>
      {amounts[index] !== undefined && <span>Installment amount {money(amounts[index])}</span>}
      <button type="button" onClick={() => setInstallments((current) => current.filter((entry) => entry.id !== row.id))}>Remove installment {index + 1}</button>
    </fieldset>)}
    <button type="button" disabled={installments.length >= 12} onClick={() => setInstallments((current) => [
      ...current, { id: nextId.current++, title: "", percent: "", dueDate: "", requiresRelease: false },
    ])}>Add installment</button>
    {installments.length > 0 && <p aria-live="polite">Installments total {shareSum / 100}%. They must add up to 100%.</p>}
    <label>Short message (optional)<textarea name="message" maxLength={500} /></label>
    <label>Payment terms (optional)<textarea name="terms" maxLength={4000} aria-describedby="terms-help" /></label>
    <p id="terms-help">Use this for any payment agreement the client should see. For example, “Final payment is due within 14 days of delivery.” Leave it blank if the due date and installments already explain what to pay.</p>
    <label className="checkbox"><input name="notifyOnFirstView" type="checkbox" />Email me when the invoice opens</label>
    <label className="checkbox"><input name="emailReceipts" type="checkbox" />Email receipts to the client</label>
    {error && <p role="alert">{error}</p>}
    <button disabled={busy}>Save draft</button>
  </form>;
}
