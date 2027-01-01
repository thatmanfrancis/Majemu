"use client";

import { useState } from "react";
import { Alert, Ask, IconButton } from "@/components/admin/kit";
import { Cut } from "@/components/admin/list-parts";
import { WriteButton } from "@/components/admin/write";
import { useChange } from "@/components/dash/kit";
import type { AccountRow } from "@/lib/admin/data";
import { number, showAgo } from "@/lib/admin/display";
import { requestJson } from "@/lib/client-api";
import { initials, showMoment } from "@/lib/dash/display";

const change = async (id: string, action: "close" | "reopen") => (await requestJson<{ message: string }>(`/api/admin/accounts/${id}`, { method: "POST", body: { action } })).message;

export function CloseAccount({ id, name, businesses }: { id: string; name: string; businesses: string[] }) {
  const { busy, problem, run, setProblem } = useChange();
  const [asking, setAsking] = useState(false);
  const list = new Intl.ListFormat("en", { type: "conjunction" }).format(businesses);
  return (
    <>
      <IconButton name="lock" size={20} label={`Close ${name}’s account`} data-tip="Close account" onClick={() => (setProblem(""), setAsking(true))} />
      {asking && (
        <Ask title={`Close ${name}’s account?`} yes="Close it" icon="lock" no="Keep" risky busy={busy} problem={problem} onYes={async () => (await run(() => change(id, "close"))) && setAsking(false)} onClose={() => setAsking(false)}>
          They’re signed out now and can’t sign in. {businesses.length > 0 && `${list} ${businesses.length === 1 ? "locks" : "lock"} for the whole team, and customers can’t pay there any more. `}
          You have 30 days to undo this. Then everything is deleted except sent invoices and receipts. We don’t email them about it, so write to them yourself.
        </Ask>
      )}
    </>
  );
}

export function ReopenAccount({ id, name }: { id: string; name: string }) {
  const { busy, problem, run } = useChange();
  return (
    <>
      <Alert>{problem}</Alert>
      <IconButton name="unlock" size={20} label={`Open ${name} again`} data-tip="Open it again" disabled={busy} onClick={() => run(() => change(id, "reopen"))} />
    </>
  );
}

export const AccountList = ({ rows, closed }: { rows: AccountRow[]; closed: boolean }) => (
  <table className="people">
    <thead>
      <tr>
        <th scope="col">Name</th>
        <th scope="col">{closed ? "Businesses" : "Email"}</th>
        <th scope="col" className="date mid">
          {closed ? "Joined" : "Teams"}
        </th>
        <th scope="col" className="date">
          {closed ? "Deleted on" : "Joined"}
        </th>
        <th scope="col" className="acts-2">
          <span className="unseen">Actions</span>
        </th>
      </tr>
    </thead>
    <tbody>
      {rows.map(({ id, name, email, emailVerified, createdAt, teams, businesses, deletedFrom }) => (
        <tr key={id}>
          <th scope="row">
            <div className="who">
              <span className="av" aria-hidden="true">
                {initials(name ?? email ?? "?")}
              </span>
              <span>
                <b title={name ?? email ?? undefined}>{name ?? email}</b>
                <small title={email ?? undefined}>{email}</small>
                {deletedFrom && <small className="phone">Deleted on {showMoment(deletedFrom)}</small>}
              </span>
            </div>
          </th>
          <td>{closed ? <Cut>{businesses.join(", ") || "None"}</Cut> : emailVerified ? "Confirmed" : "Not confirmed"}</td>
          <td className="mid">{closed ? showAgo(createdAt) : number(teams)}</td>
          <td>{deletedFrom ? showMoment(deletedFrom) : showAgo(createdAt)}</td>
          <td className="keep">
            <div className="end">
              {email && <WriteButton person={{ kind: "account", id, name: name ?? email, email }} />}
              {deletedFrom ? <ReopenAccount id={id} name={name ?? email ?? "this account"} /> : <CloseAccount id={id} name={name ?? email ?? "this person"} businesses={[]} />}
            </div>
          </td>
        </tr>
      ))}
    </tbody>
  </table>
);
