"use client";

import { useState, type FormEvent } from "react";
import { Icon } from "@/components/dash/icons";
import { Alert, Choice, Confirm, Drawer, PageHead, Text, Toggle, useChange } from "@/components/dash/kit";
import { requestJson } from "@/lib/client-api";
import { initials } from "@/lib/dash/display";

type Person = { id: string; name: string | null; email: string | null };
type Member = { role: "ADMIN" | "STAFF"; canRecordExpenses: boolean; user: Person };

const nameOf = ({ name, email }: Person) => name ?? email ?? "Someone";
const roles = [
  { name: "Owner", text: "Everything, plus the bank account and the team.", dark: true },
  { name: "Admin", text: "Clients, items, invoices, payments and money." },
  { name: "Staff", text: "Can look at clients, items and invoices. Can’t change them or see your money." },
];

export function Team({ endpoint, owner, members, canChange }: { endpoint: string; owner: Person; members: Member[]; canChange: boolean }) {
  const { busy, problem, run, setProblem } = useChange();
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<Person>();
  const [role, setRole] = useState<Member["role"]>("STAFF");

  const setMemberRole = ({ email }: Person, next: string) =>
    run(async () => {
      await requestJson(endpoint, { method: "PUT", body: { email, role: next } });
      return "Role changed.";
    });
  const allowExpenses = (id: string, canRecordExpenses: boolean) =>
    requestJson(`${endpoint}/${id}/expense-permission`, { method: "PUT", body: { canRecordExpenses } });

  const add = async (event: FormEvent<HTMLFormElement>) => {
    const data = new FormData(event.currentTarget);
    const added = await run(async () => {
      const { member } = await requestJson<{ member: { userId: string } }>(endpoint, { method: "PUT", body: { email: data.get("email"), role } });
      if (role === "STAFF" && data.has("expenses")) await allowExpenses(member.userId, true);
      return "They’re on the team.";
    });
    if (added) setAdding(false);
  };
  const remove = async () => {
    const removed = await run(async () => {
      await requestJson(`${endpoint}/${removing!.id}`, { method: "DELETE" });
      return `${nameOf(removing!)} is off the team.`;
    });
    if (removed) setRemoving(undefined);
  };

  return (
    <>
      <PageHead title="Team" lead={canChange ? undefined : "Only the owner can change this."} back={{ name: "Settings", href: "/desk/settings" }}>
        {canChange && (
          <button type="button" className="button" onClick={() => (setProblem(""), setRole("STAFF"), setAdding(true))}>
            <Icon name="plus" />
            Add someone
          </button>
        )}
      </PageHead>
      {!adding && !removing && <Alert>{problem}</Alert>}
      <div className="stack" style={{ gap: 14 }}>
        <article className="card">
          <div className="apart">
            <Who person={owner} dark />
            <span className="status on">Owner</span>
          </div>
        </article>
        {members.map((member) => (
          <article className="card" key={member.user.id}>
            <div className="apart fall">
              <Who person={member.user} />
              {canChange ? (
                <div className="row">
                  <Choice
                    label={`Role for ${nameOf(member.user)}`}
                    hidden
                    value={member.role}
                    disabled={busy}
                    onChange={(event) => setMemberRole(member.user, event.target.value)}
                  >
                    <option value="ADMIN">Admin</option>
                    <option value="STAFF">Staff</option>
                  </Choice>
                  <button type="button" className="link" onClick={() => (setProblem(""), setRemoving(member.user))}>
                    Remove
                  </button>
                </div>
              ) : (
                <span className="status">{member.role === "ADMIN" ? "Admin" : "Staff"}</span>
              )}
            </div>
            {member.role === "STAFF" && (
              <Toggle
                label="Can add expenses"
                hint="They can add what they spend. They still can’t see the full list."
                checked={member.canRecordExpenses}
                disabled={!canChange || busy}
                onChange={(event) => {
                  const allowed = event.target.checked;
                  void run(async () => {
                    await allowExpenses(member.user.id, allowed);
                    return allowed ? "They can add expenses now." : "They can’t add expenses any more.";
                  });
                }}
              />
            )}
          </article>
        ))}
      </div>
      <div className="cards">
        {roles.map(({ name, text, dark }) => (
          <article className={dark ? "card black" : "card line"} style={{ padding: 24 }} key={name}>
            <h2>{name}</h2>
            <p>{text}</p>
          </article>
        ))}
      </div>
      {adding && (
        <Drawer
          title="Add someone"
          onClose={() => setAdding(false)}
          onSubmit={add}
          problem={problem}
          foot={
            <>
              <button type="button" className="light" onClick={() => setAdding(false)}>
                Not now
              </button>
              <button className="button" disabled={busy}>
                Add to team
              </button>
            </>
          }
        >
          <Text
            label="Their email"
            name="email"
            type="email"
            required
            maxLength={254}
            placeholder="ngozi@gmail.com"
            hint="They need a Majemu account with a confirmed email first."
          />
          <Choice
            label="Role"
            hint="Staff can look but not change. Admins can do most things."
            value={role}
            onChange={(event) => setRole(event.target.value as typeof role)}
          >
            <option value="STAFF">Staff</option>
            <option value="ADMIN">Admin</option>
          </Choice>
          {role === "STAFF" && <Toggle label="Can add expenses" name="expenses" />}
        </Drawer>
      )}
      {removing && (
        <Confirm title={`Remove ${nameOf(removing)}?`} yes="Remove" busy={busy} problem={problem} onYes={remove} onClose={() => setRemoving(undefined)}>
          They won’t be able to open this business any more. What they’ve done stays.
        </Confirm>
      )}
    </>
  );
}

const Who = ({ person, dark }: { person: Person; dark?: boolean }) => (
  <div className="row" style={{ flexWrap: "nowrap", gap: 14 }}>
    <span className={`initials large ${dark ? "black" : ""}`}>{initials(nameOf(person))}</span>
    <span>
      <b>{nameOf(person)}</b>
      <small>{person.email}</small>
    </span>
  </div>
);
