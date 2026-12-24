"use client";

import { useState } from "react";
import { Icon } from "@/components/dash/icons";
import { Area, Confirm, Drawer, PageHead, Picture, Problem, Text, useChange } from "@/components/dash/kit";
import { requestJson } from "@/lib/client-api";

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

export function Clients({ clients, base, canManage, adding }: { clients: Client[]; base: string; canManage: boolean; adding: boolean }) {
  const [open, setOpen] = useState<Client | "new" | undefined>(adding ? "new" : undefined);
  const [search, setSearch] = useState("");
  const words = search.trim().toLowerCase();
  const shown = clients.filter(({ name, email, phone }) => `${name} ${email ?? ""} ${phone ?? ""}`.toLowerCase().includes(words));

  return (
    <>
      <PageHead title="Clients">
        {canManage && (
          <button type="button" className="button" onClick={() => setOpen("new")}>
            <Icon name="plus" />
            Add a client
          </button>
        )}
      </PageHead>
      {clients.length ? (
        <>
          <div className="row">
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
            <table>
              <thead>
                <tr>
                  <th scope="col" style={{ width: "44%" }}>
                    Client
                  </th>
                  <th scope="col" style={{ width: "28%" }}>
                    Phone
                  </th>
                  <th scope="col" style={{ width: "28%" }}>
                    WhatsApp
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map((client) => (
                  <tr key={client.id}>
                    <th scope="row">
                      <button type="button" className="open" onClick={() => setOpen(client)}>
                        <b>{client.name}</b>
                        <small>{client.email ?? "No email yet"}</small>
                      </button>
                    </th>
                    <td>{client.phone ?? <span className="soft skip">Not added</span>}</td>
                    <td className="skip">
                      {client.whatsappNumber ? client.whatsappOptedInAt ? "Said yes" : "Not asked" : <span className="soft">Not added</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="soft">Nobody by that name. Check the spelling or add them.</p>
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
      {open && <ClientForm base={base} client={open === "new" ? undefined : open} readOnly={!canManage} onClose={() => setOpen(undefined)} />}
    </>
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
