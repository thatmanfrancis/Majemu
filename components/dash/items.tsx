"use client";

import { useState } from "react";
import { Ranks } from "@/components/dash/ages";
import { Icon } from "@/components/dash/icons";
import { Amount, Area, Confirm, Drawer, PageHead, Picture, Problem, Text, useChange } from "@/components/dash/kit";
import { requestJson } from "@/lib/client-api";
import { count, money, readAmount, typedAmount } from "@/lib/dash/display";

type Item = { id: string; name: string; description: string | null; unitPrice: string; taxPct: string; sold?: { invoices: number; billed: string } };

export function Items({ items, base, canManage, currency, usualTax }: { items: Item[]; base: string; canManage: boolean; currency: string; usualTax: string }) {
  const [open, setOpen] = useState<Item | "new">();
  const [search, setSearch] = useState("");
  const words = search.trim().toLowerCase();
  const shown = items.filter(({ name, description }) => `${name} ${description ?? ""}`.toLowerCase().includes(words));
  const sellers = items.flatMap(({ name, sold }) => (sold ? [{ name, ...sold }] : [])).sort((one, other) => (BigInt(one.billed) < BigInt(other.billed) ? 1 : -1));
  const [best] = sellers;
  return (
    <>
      <PageHead title="Items" lead="Things you sell often. Pick them when you write an invoice.">
        {canManage && (
          <button type="button" className="button" onClick={() => setOpen("new")}>
            <Icon name="plus" />
            Add an item
          </button>
        )}
      </PageHead>
      {best && (
        <div className="pair figures">
          <section className="panel black still">
            <div>
              <p>Your best seller</p>
              <p className="big best">{best.name}</p>
            </div>
            <p>
              {money(best.billed, currency)} billed on {count(best.invoices, "invoice")}.
            </p>
          </section>
          <section className="panel agreed">
            <h2>What brings in most</h2>
            <Ranks rows={sellers.map(({ name, billed }) => ({ name, amount: billed }))} currency={currency} />
          </section>
        </div>
      )}
      {items.length > 6 && (
        <div className="find">
          <p className="soft">{count(items.length, "item")}</p>
          <div className="search">
            <Text
              label="Item name"
              hidden
              type="search"
              placeholder="Item name"
              before={<Icon name="search" />}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
        </div>
      )}
      {items.length > 0 && !shown.length && <p className="soft">Nothing by that name. Try another word.</p>}
      {items.length ? (
        <div className="cards">
          {shown.map((item) => (
            <article className="card" key={item.id} style={{ gap: 10 }}>
              <div className="apart start">
                <h2>{item.name}</h2>
                {canManage && (
                  <button type="button" className="link" style={{ marginTop: -10 }} aria-label={`Edit ${item.name}`} onClick={() => setOpen(item)}>
                    Edit
                  </button>
                )}
              </div>
              {item.description && <p className="soft">{item.description}</p>}
              {item.sold && <small>On {count(item.sold.invoices, "invoice")}</small>}
              <div className="apart last" style={{ paddingTop: 18 }}>
                <span className="big" style={{ fontSize: 26 }}>
                  {money(item.unitPrice, currency)}
                </span>
                <small>{Number(item.taxPct) ? `${item.taxPct}% tax` : "No tax"}</small>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <section className="hero empty black">
          <Picture name="coins" />
          <p className="big">Stop typing prices.</p>
          <div className="stack">
            <p style={{ maxWidth: "36ch" }}>
              {canManage ? "Save what you sell once. Its name, price and tax fill in for you." : "Items show here once an owner or admin adds them."}
            </p>
            {canManage && (
              <button type="button" className="light" onClick={() => setOpen("new")}>
                Add an item
              </button>
            )}
          </div>
        </section>
      )}
      {open && <ItemForm base={base} item={open === "new" ? undefined : open} usualTax={usualTax} onClose={() => setOpen(undefined)} />}
    </>
  );
}

function ItemForm({ base, item, usualTax, onClose }: { base: string; item?: Item; usualTax: string; onClose: () => void }) {
  const { busy, problem, run, setProblem } = useChange();
  const [price, setPrice] = useState(item ? typedAmount(item.unitPrice) : "");
  const [deleting, setDeleting] = useState(false);

  const save = async (form: HTMLFormElement) => {
    const data = new FormData(form);
    const saved = await run(async () => {
      const unitPrice = readAmount(price);
      if (unitPrice === null) throw new Problem("Enter a price, like 45,000.");
      const taxPct = String(data.get("tax")).trim() || "0";
      if (!/^\d{1,3}(\.\d{1,4})?$/.test(taxPct) || Number(taxPct) > 100) throw new Problem("Tax is a number from 0 to 100.");
      await requestJson(`${base}/items${item ? `/${item.id}` : ""}`, {
        method: item ? "PATCH" : "POST",
        body: { name: data.get("name"), description: String(data.get("description")).trim() || null, unitPrice: unitPrice.toString(), taxPct },
      });
      return "Item saved.";
    });
    if (saved) onClose();
  };
  const remove = async () => {
    const removed = await run(async () => {
      await requestJson(`${base}/items/${item!.id}`, { method: "DELETE" });
      return "Item deleted.";
    });
    if (removed) onClose();
  };

  return (
    <>
      <Drawer
        title={item?.name ?? "Add an item"}
        onClose={onClose}
        onSubmit={(event) => save(event.currentTarget)}
        problem={deleting ? undefined : problem}
        foot={
          <>
            <button type="button" className="light" onClick={() => (item ? (setProblem(""), setDeleting(true)) : onClose())}>
              {item ? "Delete" : "Not now"}
            </button>
            <button className="button" disabled={busy}>
              Save item
            </button>
          </>
        }
      >
        <Text label="Name" name="name" required maxLength={120} placeholder="Product photos" defaultValue={item?.name} />
        <Area
          label="Description (optional)"
          name="description"
          rows={2}
          maxLength={500}
          placeholder="Per photo, edited"
          defaultValue={item?.description ?? ""}
        />
        <div className="fields">
          <Amount label="Price" required placeholder="5,000" value={price} onValue={setPrice} />
          <Text label="Tax %" name="tax" inputMode="decimal" placeholder="7.5" defaultValue={item?.taxPct ?? usualTax} />
        </div>
        {item && <p className="soft">A new price only applies to new invoices.</p>}
      </Drawer>
      {deleting && (
        <Confirm title={`Delete ${item!.name}?`} yes="Delete" busy={busy} problem={problem} onYes={remove} onClose={() => (setProblem(""), setDeleting(false))}>
          You can only delete an item that isn’t on any invoice or quote.
        </Confirm>
      )}
    </>
  );
}
