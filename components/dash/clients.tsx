"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Bar } from "@/components/dash/ages";
import { Icon } from "@/components/dash/icons";
import { Area, BigAmount, Choice, Confirm, Drawer, PageHead, Picture, Problem, Text, useChange } from "@/components/dash/kit";
import { requestJson } from "@/lib/client-api";
import type { ClientRow } from "@/lib/dash/data";
import { count, initials, money, showDay } from "@/lib/dash/display";

type Client = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  notes: string | null;
  whatsappNumber: string | null;
  whatsappOptedInAt: Date | null;
};

const kinds = {
  all: { name: "Everyone", has: () => true },
  owing: { name: "Owe you", has: ({ owes }: ClientRow) => owes > 0n },
  late: { name: "Late", has: ({ late }: ClientRow) => late > 0 },
  settled: { name: "Paid up", has: ({ billed, owes }: ClientRow) => billed && !owes },
};
type Kind = keyof typeof kinds;

const periods = { this: "This year", last: "Last year", all: "All time" };
type Period = keyof typeof periods;

export function Clients({
  clients,
  owed,
  currency,
  base,
  canManage,
  adding,
}: {
  clients: ClientRow[];
  owed: bigint;
  currency: string;
  base: string;
  canManage: boolean;
  adding: boolean;
}) {
  const [open, setOpen] = useState<Client | "new" | undefined>(adding ? "new" : undefined);
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState<Kind>("all");
  // In January there is little to show for the new year, so it starts with everything.
  const [period, setPeriod] = useState<Period>(clients.some(({ paid }) => paid.this > 0n) ? "this" : "all");
  const router = useRouter();
  const close = () => {
    setOpen(undefined);
    // Without ?add, the same link can open the form again.
    if (adding) router.replace("/desk/clients", { scroll: false });
  };
  const words = search.trim().toLowerCase();
  const shown = clients.filter((client) => kinds[kind].has(client) && `${client.name} ${client.email ?? ""} ${client.phone ?? ""}`.toLowerCase().includes(words));
  const owing = clients.filter(kinds.owing.has);
  const lead = !clients.length
    ? undefined
    : !owing.length
      ? "Nobody owes you right now."
      : clients.length === 1
        ? `${clients[0].name} owes you ${money(owed, currency)}.`
        : `${owing.length === clients.length ? `All ${clients.length} of your clients owe` : `${owing.length} of your ${clients.length} clients ${owing.length === 1 ? "owes" : "owe"}`} you ${money(owed, currency)}.`;
  const hasPaid = clients.some(({ paid }) => paid.all > 0n);

  return (
    <>
      <PageHead title="Clients" lead={lead}>
        {canManage && (
          <button type="button" className="button" onClick={() => setOpen("new")}>
            <Icon name="plus" />
            Add a client
          </button>
        )}
      </PageHead>
      {clients.length ? (
        <>
          {hasPaid && (
            <div className="pair figures">
              <Payers clients={clients} currency={currency} period={period} onPeriod={setPeriod} />
              <Fastest clients={clients} />
            </div>
          )}
          <div className="find">
            <div className="chips" role="group" aria-label="Show">
              {(Object.keys(kinds) as Kind[]).map((key) => {
                const size = clients.filter(kinds[key].has).length;
                return (
                  (size > 0 || key === "all" || key === kind) && (
                    <button key={key} type="button" className="chip" aria-pressed={kind === key} onClick={() => setKind(key)}>
                      {kinds[key].name} <span>{size}</span>
                    </button>
                  )
                );
              })}
            </div>
            <div className="search">
              <Text
                label="Name, email or phone"
                hidden
                type="search"
                placeholder="Name, email or phone"
                before={<Icon name="search" />}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
          </div>
          {shown.length ? (
            <table className="people">
              <thead>
                <tr>
                  <th scope="col">Client</th>
                  <th scope="col" className="phone">
                    Phone
                  </th>
                  {canManage && (
                    <th scope="col" className="end">
                      {{ this: "Paid this year", last: "Paid last year", all: "Paid in all" }[period]}
                    </th>
                  )}
                  <th scope="col" className="end">
                    Owes you
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map((client) => (
                  <tr key={client.id}>
                    <th scope="row">
                      <button type="button" className="open" onClick={() => setOpen(client)}>
                        <span className="token" aria-hidden="true">
                          {initials(client.name)}
                        </span>
                        <b title={client.name}>{client.name}</b>
                        <small>{client.email ?? "No email yet"}</small>
                      </button>
                    </th>
                    <td className="skip phone">{client.phone ?? <span className="soft">No phone yet</span>}</td>
                    {canManage && (
                      <td className="skip end">{client.paid[period] > 0n ? money(client.paid[period], currency) : <span className="soft">Nothing yet</span>}</td>
                    )}
                    <td className="end both">
                      {client.owes > 0n ? (
                        <>
                          {money(client.owes, currency)}
                          <small className={client.late ? "strong" : undefined}>
                            {client.late ? `${count(client.late, "day")} late` : client.due ? `Due ${showDay(client.due)}` : "No due date"}
                          </small>
                        </>
                      ) : (
                        <span className="soft">{client.billed ? "Paid up" : "Not billed yet"}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="soft">{words ? "Nobody by that name. Check the spelling or add them." : "Nobody here. Pick another group above."}</p>
          )}
        </>
      ) : (
        <section className="hero empty black">
          <Picture name="coin" />
          <p className="big">Who do you work for?</p>
          <div className="stack">
            <p style={{ maxWidth: "36ch" }}>
              {canManage ? "Add a client once, then pick them on every invoice." : "Clients show here once an owner or admin adds them."}
            </p>
            {canManage && (
              <button type="button" className="light" onClick={() => setOpen("new")}>
                Add a client
              </button>
            )}
          </div>
        </section>
      )}
      {open && <ClientForm base={base} client={open === "new" ? undefined : open} readOnly={!canManage} onClose={close} />}
    </>
  );
}

/** Who has paid the most, on the black panel. */
function Payers({ clients, currency, period, onPeriod }: { clients: ClientRow[]; currency: string; period: Period; onPeriod: (period: Period) => void }) {
  const total = clients.reduce((sum, { paid }) => sum + paid[period], 0n);
  const payers = clients
    .map(({ id, name, paid }) => ({ id, name, amount: paid[period] }))
    .filter(({ amount }) => amount > 0n)
    .sort((one, other) => (one.amount < other.amount ? 1 : one.amount > other.amount ? -1 : 0));
  const most = payers[0]?.amount ?? 1n;
  // Five lines at most. The last one adds up everyone who isn't named.
  const named = payers.length > 5 ? payers.slice(0, 4) : payers;
  const others = payers.slice(named.length);
  return (
    <section className="panel black still payers">
      <div>
        <div className="apart">
          <p>Paid to you</p>
          <div className="range">
            <Choice label="Show" hidden value={period} onChange={(event) => onPeriod(event.target.value as Period)}>
              {(Object.keys(periods) as Period[]).map((key) => (
                <option key={key} value={key}>
                  {periods[key]}
                </option>
              ))}
            </Choice>
          </div>
        </div>
        <BigAmount>{money(total, currency)}</BigAmount>
      </div>
      {payers.length ? (
        <ol className="ranks">
          {named.map(({ id, name, amount }, index) => (
            <li key={id}>
              <b title={name}>{name}</b>
              <span className="number">{money(amount, currency)}</span>
              <Bar amount={amount} dark={index ? 0n : amount} most={most} />
            </li>
          ))}
          {others.length > 0 && (
            <li>
              <span>{others.length} others</span>
              <span className="number">
                {money(
                  others.reduce((sum, { amount }) => sum + amount, 0n),
                  currency,
                )}
              </span>
            </li>
          )}
        </ol>
      ) : (
        <p>Nobody paid you {periods[period].toLowerCase()}.</p>
      )}
    </section>
  );
}

function Fastest({ clients }: { clients: ClientRow[] }) {
  const quick = clients
    .flatMap(({ id, name, days }) => (days === null ? [] : [{ id, name, days }]))
    .sort((one, other) => one.days - other.days)
    .slice(0, 5);
  return (
    <section className="panel fastest">
      <div>
        <h2>Who pays fastest</h2>
        {quick.length > 0 && <small>Days from sending an invoice to full payment</small>}
      </div>
      {quick.length ? (
        <ol className="rows">
          {quick.map(({ id, name, days }) => (
            <li key={id}>
              <b title={name}>{name}</b>
              <span className="number">{days ? count(days, "day") : "Same day"}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="soft">When an invoice is paid in full, you’ll see here who paid it soonest.</p>
      )}
    </section>
  );
}

/** 0803 000 0001 as +2348030000001. */
function whatsapp(typed: string) {
  const digits = typed.replace(/\D/g, "");
  if (!digits) return null;
  if (/^0\d{10}$/.test(digits)) return `+234${digits.slice(1)}`;
  if (/^[1-9]\d{7,14}$/.test(digits)) return `+${digits}`;
  throw new Problem("Check the WhatsApp number. Use 0803 000 0001, or + and the country code.");
}

export function ClientForm({
  base,
  client,
  readOnly,
  onClose,
  onSaved,
}: {
  base: string;
  client?: Client;
  readOnly?: boolean;
  onClose: () => void;
  onSaved?: (client: Client) => void;
}) {
  const { busy, problem, run, setProblem } = useChange();
  const [deleting, setDeleting] = useState(false);

  const save = async (form: HTMLFormElement) => {
    const data = new FormData(form);
    const text = (name: string) => String(data.get(name)).trim() || null;
    const saved = await run(async () => {
      const number = whatsapp(text("whatsapp") ?? "");
      const body = {
        name: text("name"),
        email: text("email"),
        phone: text("phone"),
        address: text("address"),
        notes: text("notes"),
        // Sending the number again clears their yes to WhatsApp, so only send it when it changed.
        ...(number !== (client?.whatsappNumber ?? null) && { whatsappNumber: number }),
      };
      const result = await requestJson<{ client: Client }>(`${base}/clients${client ? `/${client.id}` : ""}`, { method: client ? "PATCH" : "POST", body });
      onSaved?.(result.client);
      return client ? "Client saved." : `${result.client.name} is added.`;
    });
    if (saved) onClose();
  };
  const remove = async () => {
    const removed = await run(async () => {
      await requestJson(`${base}/clients/${client!.id}`, { method: "DELETE" });
      return "Client deleted.";
    });
    if (removed) onClose();
  };

  return (
    <>
      <Drawer
        title={client?.name ?? "Add a client"}
        onClose={onClose}
        onSubmit={(event) => save(event.currentTarget)}
        problem={deleting ? undefined : problem}
        foot={
          !readOnly && (
            <>
              <button type="button" className="light" onClick={() => (client ? (setProblem(""), setDeleting(true)) : onClose())}>
                {client ? "Delete" : "Not now"}
              </button>
              <button className="button" disabled={busy}>
                Save client
              </button>
            </>
          )
        }
      >
        <fieldset disabled={readOnly} className="stack">
          <Text label="Name" name="name" required maxLength={120} placeholder="Zuma Homes" defaultValue={client?.name} />
          <Text
            label="Email"
            name="email"
            type="email"
            maxLength={254}
            placeholder="pay@zumahomes.com"
            hint="Reminders and receipts go here."
            defaultValue={client?.email ?? ""}
          />
          <div className="fields">
            <Text label="Phone" name="phone" type="tel" maxLength={30} placeholder="0803 000 0001" defaultValue={client?.phone ?? ""} />
            <Text label="WhatsApp" name="whatsapp" type="tel" maxLength={30} placeholder="0803 000 0001" defaultValue={client?.whatsappNumber ?? ""} />
          </div>
          {client?.whatsappOptedInAt && <small>They said yes to WhatsApp. If you change the number, they’ll need to say yes again.</small>}
          <Area label="Address" name="address" rows={2} maxLength={500} placeholder="4 Marina Road, Lagos" defaultValue={client?.address ?? ""} />
          <Area
            label="Private notes"
            name="notes"
            rows={2}
            maxLength={4000}
            hint="Only your team sees this."
            placeholder="Pays faster when Ngozi is copied"
            defaultValue={client?.notes ?? ""}
          />
        </fieldset>
      </Drawer>
      {deleting && client && (
        <Confirm
          title={`Delete ${client.name}?`}
          yes="Delete"
          busy={busy}
          problem={problem}
          onYes={remove}
          onClose={() => (setProblem(""), setDeleting(false))}
        >
          You can only delete a client who isn’t on any invoice or quote.
        </Confirm>
      )}
    </>
  );
}
