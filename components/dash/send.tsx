"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/dash/icons";
import { Alert, CopyLink, Text, useAddress, useChange, useDialog } from "@/components/dash/kit";
import { requestJson } from "@/lib/client-api";
import type { Document } from "@/lib/dash/data";
import { money, showDay } from "@/lib/dash/display";

type Props = { invoice: Document; endpoint: string; canManage: boolean; seller: string };

/** The ways to send a shared invoice or quote: WhatsApp, email, or the link itself. */
export function SendWays({ invoice, endpoint, canManage, seller }: Props) {
  const { details, client, path } = invoice;
  const address = useAddress(path);
  const { busy, problem, run } = useChange();
  const [asking, setAsking] = useState(false);
  const [email, setEmail] = useState("");
  const quote = details.type === "QUOTE";
  const paid = details.status === "PAID";
  const amount = money(quote || paid ? details.total : details.balance, details.currency);
  const due = quote ? details.dueDate : invoice.due;
  const words = quote
    ? `Hello ${client.name}, this is ${seller}. Here is our price of ${amount}${due ? `, good until ${showDay(due, true)}` : ""}. You can say yes on this page:`
    : paid
      ? `Hello ${client.name}, this is ${seller}. Your invoice is paid in full. You can see it and your receipts here:`
      : `Hello ${client.name}, this is ${seller}. Here is your invoice, with ${amount} to pay${due ? `, ${invoice.late ? "which was due" : "due"} ${showDay(due, true)}` : ""}:`;
  const whatsapp = `https://wa.me/${client.whatsappNumber?.replace("+", "") ?? ""}?text=${encodeURIComponent(`${words}\n${address}`)}`;

  const send = async () => {
    const sent = await run(async () => {
      const { recipient } = await requestJson<{ recipient: string }>(`${endpoint}/email`, { method: "POST", body: client.email ? {} : { email: email.trim() } });
      return `On its way to ${recipient}.`;
    });
    if (sent) setAsking(false);
  };

  return (
    <div className="ways">
      <a className="button" href={whatsapp} target="_blank" rel="noreferrer">
        <Icon name="chat" />
        <span>
          WhatsApp
          <small>{client.whatsappNumber ? `Opens your chat with ${client.name}` : "Pick the chat to send it to"}</small>
        </span>
      </a>
      {canManage && (
        <button type="button" className="light" disabled={busy} aria-expanded={client.email ? undefined : asking} onClick={() => (client.email ? send() : setAsking(!asking))}>
          <Icon name="mail" />
          <span>
            Email
            <small>{client.email ?? `Add an address for ${client.name}`}</small>
          </span>
        </button>
      )}
      <CopyLink path={path} className="light" />
      {asking && !client.email && (
        <form
          className="row"
          onSubmit={(event) => {
            event.preventDefault();
            send();
          }}
        >
          <Text
            label={`Email for ${client.name}`}
            hidden
            type="email"
            required
            autoFocus
            maxLength={254}
            placeholder="name@business.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <button className="button" disabled={busy}>
            Send
          </button>
        </form>
      )}
      <Alert>{problem}</Alert>
    </div>
  );
}

export function SendBox({ onClose, ...props }: Props & { onClose: () => void }) {
  const { canManage, invoice } = props;
  const { client, details } = invoice;
  return (
    <dialog {...useDialog(onClose)} className="confirm send" aria-label="Send it">
      <button type="button" className="square" aria-label="Close" onClick={onClose}>
        <Icon name="close" />
      </button>
      <h2>Send it to {client.name}</h2>
      <p>They open the link to see the {details.type === "QUOTE" ? "price and say yes" : "invoice and pay"}. They don’t need an account.</p>
      <SendWays {...props} />
      {canManage && (
        <Link className="link" href="/desk/clients">
          Change their number or email
        </Link>
      )}
    </dialog>
  );
}
