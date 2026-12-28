"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ClientForm } from "@/components/dash/clients";
import { Day } from "@/components/dash/day";
import { Icon } from "@/components/dash/icons";
import { Alert, Amount, Area, Choice, Confirm, PageHead, Problem, Text, Toggle, useChange } from "@/components/dash/kit";
import { Paper, type PaperStyle } from "@/components/dash/paper";
import { requestJson } from "@/lib/client-api";
import { money, readAmount, today, typedAmount } from "@/lib/dash/display";
import type { Document } from "@/lib/dash/data";
import type { Business } from "@/lib/dash/session";
import { hundredths } from "@/lib/format-money";
import { calculateInvoiceAmounts, calculateLineTotal, splitInvoiceTotal } from "@/lib/invoice-calculations";

type Client = { id: string; name: string; email: string | null; address: string | null };
type Item = { id: string; name: string; description: string | null; unitPrice: string; taxPct: string };
type Line = { key: number; itemId: string; description: string; qty: string; price: string; taxPct: string };
type Part = { key: number; title: string; percent: string; dueDate: string; requiresRelease: boolean };
type Draft = Document["details"];

const day = 86_400_000;
const dateBox = (date: Date | null) => (date ? new Date(date).toISOString().slice(0, 10) : "");
const daysAfter = (date: string, days: number) => dateBox(new Date(new Date(date).getTime() + days * day));
const usualDays = [7, 3, 1];

/** Turns the saved amounts of the parts back into the shares they came from. */
function sharesOf({ total, installments }: Draft) {
  const whole = BigInt(total);
  let sum = 0n;
  let used = 0n;
  return installments.map(({ amount }) => {
    sum += BigInt(amount);
    const upTo = whole ? (sum * 10_000n + whole - 1n) / whole : 0n;
    const share = upTo - used;
    used = upTo;
    return String(Number(share) / 100);
  });
}

/** Only the amount of a discount is saved. Show it as a percentage when it is a round one. */
function discountOf({ subtotal, discount }: Draft): { kind: "percent" | "amount" | "none"; value: string } {
  if (discount === "0") return { kind: "none", value: "" };
  const share = Math.round((Number(discount) / Number(subtotal)) * 200) * 50;
  const same = share && (BigInt(subtotal) * BigInt(share) + 5_000n) / 10_000n === BigInt(discount);
  return same ? { kind: "percent", value: String(share / 100) } : { kind: "amount", value: typedAmount(discount) };
}

export function InvoiceEditor({
  base,
  business,
  clients,
  items,
  type: startType,
  draft,
  copy,
  monthly,
  clientId,
}: {
  base: string;
  business: Business;
  clients: Client[];
  items: Item[];
  type: "INVOICE" | "QUOTE";
  draft?: Draft;
  /** The draft is only a starting point, so saving makes a new one. */
  copy?: boolean;
  /** This draft is what monthly invoices are copied from. */
  monthly?: boolean;
  clientId?: string;
}) {
  const router = useRouter();
  const { busy, problem, run } = useChange();
  const key = useRef(100);
  // A draft keeps its ID after the first save, so trying again can't make a second one.
  const saved = useRef(copy ? undefined : draft?.id);
  const [type, setType] = useState(startType);
  const [client, setClient] = useState(draft?.clientId ?? clientId ?? "");
  const [added, setAdded] = useState<Client>();
  const [addingClient, setAddingClient] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const fresh = !draft || copy;
  const [issueDate, setIssueDate] = useState(fresh ? today() : dateBox(draft.issueDate));
  const [dueDate, setDueDate] = useState(fresh ? daysAfter(today(), 14) : dateBox(draft.dueDate));
  const blank = { itemId: "", description: "", qty: "1", price: "", taxPct: business.defaultVatPct };
  const [lines, setLines] = useState<Line[]>(
    draft?.items.length
      ? draft.items.map((line, index) => ({
          key: index,
          itemId: line.itemId ?? "",
          description: line.description,
          qty: line.qty,
          price: typedAmount(line.unitPrice),
          taxPct: line.taxPct,
        }))
      : [{ key: 0, ...blank }],
  );
  const [discount, setDiscount] = useState(draft ? discountOf(draft) : { kind: "none" as const, value: "" });
  const [parts, setParts] = useState<Part[]>(() => {
    const shares = draft ? sharesOf(draft) : [];
    return (
      draft?.installments.map((part, index) => ({
        key: index,
        title: part.title,
        percent: shares[index],
        dueDate: copy ? "" : dateBox(part.dueDate),
        requiresRelease: part.requiresRelease,
      })) ?? []
    );
  });
  const [reminders, setReminders] = useState(draft && draft.type === "INVOICE" ? draft.reminderDaysBefore : [3, 1]);
  const [otherDay, setOtherDay] = useState<string>();
  const [receipts, setReceipts] = useState(draft && draft.type === "INVOICE" ? draft.receiptChannels.includes("EMAIL") : true);
  const [tellMe, setTellMe] = useState(draft?.notifyOnFirstView ?? true);
  const [message, setMessage] = useState(draft?.message ?? "");
  const [notes, setNotes] = useState(draft?.notes ?? "");
  const [terms, setTerms] = useState(draft?.terms ?? "");
  const [look, setLook] = useState((draft?.style as PaperStyle | null) ?? null);

  const everyone = added && !clients.some(({ id }) => id === added.id) ? [...clients, added] : clients;
  const who = everyone.find(({ id }) => id === client);
  const quote = type === "QUOTE";
  const thing = quote ? "quote" : "invoice";

  // The same sums the server does, so the numbers here are the ones that get saved.
  const sums = lines.map((line) => {
    const price = readAmount(line.price);
    const ready =
      price !== null &&
      /^\d{1,7}(?:\.\d{1,4})?$/.test(line.qty) &&
      Number(line.qty) > 0 &&
      /^\d{1,3}(?:\.\d{1,4})?$/.test(line.taxPct) &&
      Number(line.taxPct) <= 100;
    return { price: price ?? 0n, total: ready ? calculateLineTotal(price, line.qty) : null, taxPct: ready ? line.taxPct : "0" };
  });
  const off = discount.kind === "none" ? 0n : readAmount(discount.value || "0");
  const share = (value: string) => {
    const read = hundredths(value.trim());
    return read !== null && read > 0n && read <= 10_000n ? Number(read) : null;
  };
  let amounts = { subtotal: 0n, discount: 0n, vatAmount: 0n, total: 0n };
  let discountFits = off !== null && (discount.kind !== "percent" || off <= 10_000n);
  try {
    const known = sums.map(({ total, taxPct }) => ({ lineTotal: total ?? 0n, taxPct }));
    amounts = calculateInvoiceAmounts(
      known,
      discountFits && discount.kind === "amount" ? off! : 0n,
      discountFits && discount.kind === "percent" ? Number(off) : undefined,
    );
  } catch {
    discountFits = false;
  }
  const shares = parts.map(({ percent }) => share(percent));
  const covered = shares.reduce<number>((sum, value) => sum + (value ?? 0), 0);
  const partAmounts = splitInvoiceTotal(
    amounts.total,
    shares.map((value) => value ?? 0),
  );
  const show = (amount: bigint) => money(amount, business.currency);

  const setLine = (at: number, changes: Partial<Line>) => setLines((all) => all.map((line) => (line.key === at ? { ...line, ...changes } : line)));
  const setPart = (at: number, changes: Partial<Part>) => setParts((all) => all.map((part) => (part.key === at ? { ...part, ...changes } : part)));

  /** Splits evenly while nobody has typed their own shares. */
  const addPart = () =>
    setParts((all) => {
      const even = all.every(({ percent }, index) => percent === evenShares(all.length)[index]);
      const next = [...all, ...(all.length ? [] : [part("To start")]), part(all.length ? "" : "When it’s done")];
      return even ? next.map((one, index) => ({ ...one, percent: evenShares(next.length)[index] })) : next;
    });
  const part = (title: string): Part => ({ key: key.current++, title, percent: "", dueDate: "", requiresRelease: false });

  async function save() {
    if (!client) throw new Problem("Pick who it’s for.");
    if (lines.some((line, index) => sums[index].total === null || !line.description.trim()))
      throw new Problem("Each line needs a description, a quantity and a price.");
    if (!discountFits || off === null) throw new Problem("Check the discount. It can’t be more than the invoice.");
    if (parts.length && (shares.some((value) => value === null) || covered !== 10_000)) throw new Problem("The parts need to add up to 100%.");
    if (parts.some(({ title }) => !title.trim())) throw new Problem("Give each part a name.");
    if (dueDate && dueDate < issueDate)
      throw new Problem(quote ? "The last day has to come after the date of the quote." : "The due date has to come after the date of the invoice.");
    const dated = Boolean(dueDate || parts.some((one) => one.dueDate));
    const body = {
      clientId: client,
      type,
      issueDate,
      dueDate: dueDate || null,
      ...(discount.kind === "percent" ? { discountBasisPoints: Number(off) } : { discount: off.toString() }),
      notes: notes.trim() || null,
      terms: terms.trim() || null,
      message: message.trim() || null,
      receiptChannels: receipts && !quote ? ["EMAIL"] : [],
      notifyOnFirstView: tellMe,
      reminderDaysBefore: quote || !dated ? [] : reminders,
      style: look,
      items: lines.map((line, index) => ({
        itemId: line.itemId || undefined,
        description: line.description.trim(),
        qty: line.qty,
        unitPrice: sums[index].price.toString(),
        taxPct: line.taxPct,
      })),
      installments: parts.map((one, index) => ({
        title: one.title.trim(),
        basisPoints: shares[index],
        dueDate: one.dueDate || undefined,
        requiresRelease: one.requiresRelease,
      })),
    };
    const { invoice } = await requestJson<{ invoice: { id: string } }>(`${base}/invoices${saved.current ? `/${saved.current}` : ""}`, {
      method: saved.current ? "PUT" : "POST",
      body: !saved.current && !quote && draft?.type === "QUOTE" ? { ...body, quoteId: draft.id } : body,
    });
    saved.current = invoice.id;
    return invoice.id;
  }
  const saveDraft = () =>
    run(async () => {
      const first = !saved.current;
      const id = await save();
      if (first) router.replace(`/desk/invoices/${id}`);
      return monthly ? "Saved. The next one will use this." : "Draft saved.";
    });
  const shareIt = () =>
    run(async () => {
      const id = await save();
      await requestJson(`${base}/invoices/${id}/publish`, { method: "POST" });
      router.replace(`/desk/invoices/${id}?shared=1`);
    });
  const discard = () =>
    run(async () => {
      await requestJson(`${base}/invoices/${saved.current}/cancel`, { method: "POST" });
      router.replace(quote ? "/desk/quotes" : "/desk/invoices");
      return "Draft discarded.";
    });

  const buttons = (
    <>
      <button type="button" className={monthly ? "button" : "light"} disabled={busy} onClick={saveDraft}>
        {monthly ? "Save" : "Save draft"}
      </button>
      {!monthly && (
        <button type="button" className="button" disabled={busy} onClick={shareIt}>
          Share {thing}
        </button>
      )}
    </>
  );

  return (
    <div className="stack editor" style={{ gap: 28 }}>
      <PageHead
        title={monthly ? "Monthly invoice" : fresh ? `New ${thing}` : `Your ${thing}`}
        lead={monthly ? "Every new one starts from this. Changes apply from the next one." : "Nobody sees it until you share it."}
        back={
          monthly
            ? { name: "Monthly invoices", href: "/desk/monthly" }
            : quote
              ? { name: "Quotes", href: "/desk/quotes" }
              : { name: "Invoices", href: "/desk/invoices" }
        }
      >
        {buttons}
      </PageHead>
      <Alert>{problem}</Alert>

      <div className="beside" style={{ gap: 48 }}>
        <div className="stack far">
          <section className="stack">
            <h2>Who is it for?</h2>
            <div className="fields">
              <Choice
                wide
                label="Client"
                value={client}
                onChange={(event) => (event.target.value === "new" ? setAddingClient(true) : setClient(event.target.value))}
                hint={who && !who.email && !quote ? "No email yet, so reminders and receipts can’t reach them." : undefined}
              >
                <option value="" disabled>
                  Pick a client
                </option>
                {everyone.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
                <option value="new">Add a new client</option>
              </Choice>
              {fresh && (
                <Choice wide label="This is" value={type} onChange={(event) => setType(event.target.value as typeof type)}>
                  <option value="INVOICE">An invoice</option>
                  <option value="QUOTE">A quote</option>
                </Choice>
              )}
              <Day label="Date" required value={issueDate} onChange={(event) => setIssueDate(event.target.value)} />
              <Day label={quote ? "Good until" : "Due"} min={issueDate} value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
            </div>
          </section>

          <section className="stack">
            <h2>{quote ? "What will you do?" : "What did you do?"}</h2>
            {lines.map((line, index) => (
              <div className="card line" key={line.key}>
                <div className="apart">
                  <b>Line {index + 1}</b>
                  {lines.length > 1 && (
                    <button
                      type="button"
                      className="link"
                      aria-label={`Remove line ${index + 1}`}
                      onClick={() => setLines((all) => all.filter((one) => one.key !== line.key))}
                    >
                      Remove
                    </button>
                  )}
                </div>
                <div className="fields one">
                  {items.length > 0 && (
                    <Choice
                      label="Saved item"
                      value={line.itemId}
                      onChange={(event) => {
                        const item = items.find(({ id }) => id === event.target.value);
                        setLine(
                          line.key,
                          item ? { itemId: item.id, description: item.name, price: typedAmount(item.unitPrice), taxPct: item.taxPct } : { itemId: "" },
                        );
                      }}
                    >
                      <option value="">Type my own</option>
                      {items.map(({ id, name }) => (
                        <option key={id} value={id}>
                          {name}
                        </option>
                      ))}
                    </Choice>
                  )}
                  <Text
                    wide={!items.length}
                    label="Description"
                    maxLength={500}
                    placeholder="Shop page design"
                    value={line.description}
                    onChange={(event) => setLine(line.key, { description: event.target.value })}
                  />
                </div>
                <div className="fields three">
                  <Text label="Quantity" inputMode="decimal" value={line.qty} onChange={(event) => setLine(line.key, { qty: event.target.value.trim() })} />
                  <Amount label="Price" placeholder="200,000" value={line.price} onValue={(price) => setLine(line.key, { price })} />
                  <Text label="Tax %" inputMode="decimal" value={line.taxPct} onChange={(event) => setLine(line.key, { taxPct: event.target.value.trim() })} />
                </div>
                <div className="apart">
                  <small>Line total</small>
                  <b className="number">{show(sums[index].total ?? 0n)}</b>
                </div>
              </div>
            ))}
            <button
              type="button"
              className="light"
              disabled={lines.length >= 100}
              onClick={() => setLines((all) => [...all, { key: key.current++, ...blank }])}
            >
              <Icon name="plus" />
              Add a line
            </button>
            <div className="fields">
              <Choice
                wide={discount.kind === "none"}
                label="Discount"
                value={discount.kind}
                onChange={(event) => setDiscount({ kind: event.target.value as "none", value: "" })}
              >
                <option value="none">None</option>
                <option value="percent">Percentage</option>
                <option value="amount">Fixed amount</option>
              </Choice>
              {discount.kind === "percent" && (
                <Text
                  label="How much"
                  before="%"
                  inputMode="decimal"
                  placeholder="10"
                  value={discount.value}
                  onChange={(event) => setDiscount({ kind: "percent", value: event.target.value })}
                />
              )}
              {discount.kind === "amount" && (
                <Amount label="How much" placeholder="10,000" value={discount.value} onValue={(value) => setDiscount({ kind: "amount", value })} />
              )}
            </div>
            <div className="card black" aria-live="polite">
              <div className="apart">
                <p>Total</p>
                <p className="big">{show(amounts.total)}</p>
              </div>
              {(amounts.discount > 0n || amounts.vatAmount > 0n) && (
                <small>
                  {show(amounts.subtotal)}
                  {amounts.discount > 0n && `, less ${show(amounts.discount)} discount`}
                  {amounts.vatAmount > 0n && `, plus ${show(amounts.vatAmount)} tax`}
                </small>
              )}
            </div>
          </section>

          <section className="stack">
            <div>
              <h2>Take it in parts?</h2>
              <small style={{ marginTop: 6 }}>Up to 12 parts. Leave this out to be paid once.</small>
            </div>
            {parts.map((one, index) => (
              <div className="card line" key={one.key}>
                <div className="apart">
                  <b>Part {index + 1}</b>
                  <span className="row">
                    <b className="number">{show(partAmounts[index] ?? 0n)}</b>
                    <button
                      type="button"
                      className="link"
                      aria-label={`Remove part ${index + 1}`}
                      onClick={() => setParts((all) => all.filter((other) => other.key !== one.key))}
                    >
                      Remove
                    </button>
                  </span>
                </div>
                <div className="fields">
                  <Text
                    wide
                    label="Name"
                    maxLength={120}
                    placeholder="When it’s done"
                    value={one.title}
                    onChange={(event) => setPart(one.key, { title: event.target.value })}
                  />
                  <Text
                    label="Share %"
                    inputMode="decimal"
                    placeholder="50"
                    value={one.percent}
                    onChange={(event) => setPart(one.key, { percent: event.target.value.trim() })}
                  />
                  <Day label="Due" value={one.dueDate} onChange={(event) => setPart(one.key, { dueDate: event.target.value })} />
                </div>
                <Toggle
                  label="Wait for me to release it"
                  hint="Your client can’t pay this part until you say so."
                  checked={one.requiresRelease}
                  onChange={(event) => setPart(one.key, { requiresRelease: event.target.checked })}
                />
              </div>
            ))}
            <div className="apart fall">
              <button type="button" className="light" disabled={parts.length >= 12} onClick={addPart}>
                <Icon name="plus" />
                {parts.length ? "Add a part" : "Split it into parts"}
              </button>
              {parts.length > 0 && <small aria-live="polite">{covered === 10_000 ? "100% covered" : `${covered / 100}% covered. It needs to be 100%.`}</small>}
            </div>
          </section>

          {!quote && (
            <section className="stack">
              <h2>Let Majemu chase it</h2>
              <fieldset>
                <legend>Remind them by email, at 9 AM</legend>
                <div className="row">
                  {[...new Set([...usualDays, ...reminders])]
                    .sort((one, other) => other - one)
                    .map((days) => {
                      const on = reminders.includes(days);
                      return (
                        <button
                          key={days}
                          type="button"
                          className={`${on ? "button" : "light"} little`}
                          aria-pressed={on}
                          disabled={!on && reminders.length >= 5}
                          onClick={() => setReminders((all) => (on ? all.filter((one) => one !== days) : [...all, days]))}
                        >
                          {days} {days === 1 ? "day" : "days"} before
                        </button>
                      );
                    })}
                  {otherDay === undefined && reminders.length < 5 && (
                    <button type="button" className="light little" onClick={() => setOtherDay("")}>
                      Another day
                    </button>
                  )}
                </div>
                {otherDay !== undefined && (
                  <div className="row" style={{ marginTop: 14, alignItems: "flex-end" }}>
                    <Text
                      label="Days before, 1 to 30"
                      type="number"
                      min={1}
                      max={30}
                      value={otherDay}
                      autoFocus
                      onChange={(event) => setOtherDay(event.target.value)}
                    />
                    <button
                      type="button"
                      className="light"
                      disabled={!/^([1-9]|[12]\d|30)$/.test(otherDay)}
                      onClick={() => {
                        setReminders((all) => [...new Set([...all, Number(otherDay)])]);
                        setOtherDay(undefined);
                      }}
                    >
                      Add it
                    </button>
                  </div>
                )}
                {!dueDate && !parts.some((one) => one.dueDate) && reminders.length > 0 && (
                  <small style={{ marginTop: 12 }}>Add a due date first. Reminders count back from it.</small>
                )}
              </fieldset>
              <Toggle label="Email a receipt after each payment" checked={receipts} onChange={(event) => setReceipts(event.target.checked)} />
              <Toggle label="Tell me when they first open it" checked={tellMe} onChange={(event) => setTellMe(event.target.checked)} />
            </section>
          )}

          <section className="stack">
            <h2>Anything to add?</h2>
            {quote && <Toggle label="Tell me when they first open it" checked={tellMe} onChange={(event) => setTellMe(event.target.checked)} />}
            <Area
              label="Short message"
              maxLength={500}
              rows={2}
              placeholder="Thank you for choosing us."
              hint={`${message.length} of 500 letters. Your client reads this first.`}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
            />
            <Area
              label="Terms"
              maxLength={4000}
              rows={2}
              placeholder="For example, work starts after the first part is paid"
              value={terms}
              onChange={(event) => setTerms(event.target.value)}
            />
            <Area
              label="Private notes"
              maxLength={4000}
              rows={2}
              hint="Only your team sees this."
              placeholder="Something to remember about this job"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          </section>

          <section className="stack">
            <h2>How should it look?</h2>
            <div className="fields">
              <Choice
                wide={!look}
                label="Layout"
                value={look?.layout ?? (look ? "CLASSIC" : "")}
                onChange={(event) =>
                  setLook(
                    event.target.value
                      ? { brandColor: look?.brandColor ?? business.look.brandColor, layout: event.target.value as PaperStyle["layout"] }
                      : null,
                  )
                }
              >
                <option value="">My usual</option>
                <option value="CLASSIC">Classic</option>
                <option value="MODERN">Modern</option>
                <option value="MINIMAL">Minimal</option>
              </Choice>
              {look && (
                <Text
                  label="Colour"
                  type="color"
                  value={look.brandColor ?? business.look.brandColor}
                  onChange={(event) => setLook({ ...look, brandColor: event.target.value })}
                />
              )}
            </div>
          </section>
        </div>

        <aside className="stack follow">
          <h2>How it will look</h2>
          <div className="card">
            <Paper
              style={{ ...business.look, ...look }}
              invoice={{
                type,
                number: draft && !copy ? draft.number : "Gets its number when you save",
                currency: business.currency,
                issueDate,
                dueDate: dueDate || null,
                seller: business,
                client: who ?? { name: "Your client" },
                items: lines.map((line, index) => ({
                  description: line.description || "What you did",
                  quantity: line.qty || "0",
                  unitPrice: sums[index].price.toString(),
                  lineTotal: (sums[index].total ?? 0n).toString(),
                })),
                subtotal: amounts.subtotal.toString(),
                discount: amounts.discount.toString(),
                vatAmount: amounts.vatAmount.toString(),
                total: amounts.total.toString(),
                message,
                terms,
              }}
            />
          </div>
        </aside>
      </div>

      <Alert>{problem}</Alert>
      <div className="row">
        {buttons}
        {!fresh && !monthly && (
          <button type="button" className="link" onClick={() => setDiscarding(true)}>
            Discard draft
          </button>
        )}
        {!fresh && !monthly && !quote && (
          <Link className="link" href={`/desk/monthly?draft=${draft.id}`}>
            Send it every month
          </Link>
        )}
      </div>

      {addingClient && (
        <ClientForm
          base={base}
          onClose={() => setAddingClient(false)}
          onSaved={(saved) => {
            setAdded(saved);
            setClient(saved.id);
          }}
        />
      )}
      {discarding && (
        <Confirm title="Discard this draft?" yes="Discard it" busy={busy} problem={problem} onClose={() => setDiscarding(false)} onYes={discard}>
          Nobody has seen it, so nothing goes to your client. You can’t get it back.
        </Confirm>
      )}
    </div>
  );
}

/** 3 parts are 33.33, 33.33 and 33.34, so that they always make 100. */
const evenShares = (parts: number) =>
  Array.from({ length: parts }, (_, index) => {
    const even = Math.floor(10_000 / parts);
    return String((index === parts - 1 ? 10_000 - even * (parts - 1) : even) / 100);
  });
