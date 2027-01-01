"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/admin/icons";
import { Alert, IconButton, Modal } from "@/components/admin/kit";
import { Cut } from "@/components/admin/list-parts";
import { useChange } from "@/components/dash/kit";
import type { EmailRow } from "@/lib/admin/data";
import { counted, emailName } from "@/lib/admin/display";
import { requestJson } from "@/lib/client-api";
import { showTime } from "@/lib/dash/display";

export const EmailList = ({ rows, waiting }: { rows: EmailRow[]; waiting: boolean }) => (
  <table className="people">
    <thead>
      <tr>
        <th scope="col">Email</th>
        <th scope="col">To</th>
        <th scope="col" className="mid">
          From
        </th>
        <th scope="col" className="time">
          {waiting ? "Goes out" : "Tries"}
        </th>
        {!waiting && (
          <th scope="col" className="acts-2">
            <span className="unseen">Actions</span>
          </th>
        )}
      </tr>
    </thead>
    <tbody>
      {rows.map((email) => (
        <EmailLine key={email.id} email={email} waiting={waiting} />
      ))}
    </tbody>
  </table>
);

function EmailLine({ email, waiting }: { email: EmailRow; waiting: boolean }) {
  const { busy, problem, run } = useChange();
  const [open, setOpen] = useState(false);
  const act = async (action: "send" | "dismiss") => {
    if (await run(async () => (await requestJson<{ message: string }>(`/api/admin/emails/${email.id}`, { method: "POST", body: { action } })).message)) setOpen(false);
  };
  const { event, recipient, business, attemptCount, lastError } = email;
  const limited = lastError === "EmailLimitError";
  const facts: [string, React.ReactNode][] = [
    ["To", recipient ?? "Nobody"],
    ["From", <Link key="from" href={`/admin/businesses/${business.id}`}>{business.name}</Link>],
    ["Tries so far", attemptCount],
    ...(waiting ? [["Goes out from", showTime(email.nextAttemptAt)] as [string, string]] : []),
    ...(lastError && lastError !== "Error" ? [["What went wrong", limited ? "Resend’s sending limit was reached" : lastError] as [string, string]] : []),
  ];
  return (
    <tr>
      <th scope="row">
        <button type="button" className="who" onClick={() => setOpen(true)}>
          <span className="sq">
            <Icon name="mail" />
          </span>
          <span>
            <b title={emailName(event)}>{emailName(event)}</b>
            <small className="phone">To {recipient ?? "nobody"}</small>
          </span>
        </button>
        {!open && <Alert>{problem}</Alert>}
        {open && (
          <Modal kind="side" label={emailName(event)} onClose={() => setOpen(false)}>
            <div className="whose">
              <span className="sq">
                <Icon name="mail" />
              </span>
              <IconButton name="close" label="Close" onClick={() => setOpen(false)} />
            </div>
            <h2>{emailName(event)}</h2>
            <dl className="facts one">
              {facts.map(([name, value]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <Alert>{problem}</Alert>
            {!waiting && (
              <div className="acts">
                <button type="button" className="btn go" disabled={busy} onClick={() => act("send")}>
                  <Icon name="again" />
                  Send again
                </button>
                <button type="button" className="btn" aria-label="Dismiss this email" data-tip="Dismiss" disabled={busy} onClick={() => act("dismiss")}>
                  <Icon name="close" />
                </button>
              </div>
            )}
          </Modal>
        )}
      </th>
      <td>
        <Cut>{recipient ?? "Nobody"}</Cut>
      </td>
      <td className="mid">
        <Cut>{business.name}</Cut>
      </td>
      <td>{waiting ? showTime(email.nextAttemptAt) : counted(attemptCount, "try", "tries")}</td>
      {!waiting && (
        <td className="keep">
          <div className="end">
            <IconButton name="again" size={20} label={`Send to ${recipient} again`} data-tip="Send again" disabled={busy} onClick={() => act("send")} />
            <IconButton name="close" size={20} label={`Dismiss the email to ${recipient}`} data-tip="Dismiss" disabled={busy} onClick={() => act("dismiss")} />
          </div>
        </td>
      )}
    </tr>
  );
}
