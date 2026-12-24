"use client";

import type { FormEvent } from "react";
import { Alert, Area, Choice, Text, useChange } from "@/components/dash/kit";
import { requestJson } from "@/lib/client-api";
import { chooseBusiness } from "@/lib/dash/actions";

type Business = { id: string; name: string; address: string | null; workspaceType: string | null; taxId: string | null; logoUrl: string | null };

const kinds = [
  { value: "FREELANCER", name: "Freelancer", hint: "Just me" },
  { value: "ORGANIZATION", name: "Business", hint: "A team or company" },
];

/** Creates a business, or changes the one it is given. */
export function BusinessForm({ business }: { business?: Business }) {
  const { busy, problem, run } = useChange();
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = (name: string) => String(data.get(name)).trim() || null;
    const body = { name: text("name"), address: text("address"), workspaceType: data.get("kind"), taxId: text("taxId"), logoUrl: text("logoUrl") };
    return run(async () => {
      if (business) {
        await requestJson(`/api/workspaces/${business.id}`, { method: "PATCH", body });
        return "Saved. New invoices use this.";
      }
      const { workspace } = await requestJson<{ workspace: { id: string } }>("/api/workspaces", { method: "POST", body });
      await chooseBusiness(workspace.id);
    });
  };

  const kind = business?.workspaceType ?? "FREELANCER";
  const name = <Text wide label="Business name" name="name" required maxLength={120} placeholder="Okafor Studio" defaultValue={business?.name} />;
  const address = (
    <Area
      wide
      label="Billing address"
      name="address"
      required
      maxLength={500}
      rows={2}
      placeholder="12 Allen Avenue, Ikeja, Lagos"
      defaultValue={business?.address ?? ""}
    />
  );
  const taxId = <Text label="Tax ID (optional)" name="taxId" maxLength={100} placeholder="12345678-0001" defaultValue={business?.taxId ?? ""} />;
  const logo = (
    <Text
      label="Logo link (optional)"
      name="logoUrl"
      type="url"
      pattern="https://.+"
      title="A link that starts with https://"
      maxLength={2048}
      placeholder="https://"
      defaultValue={business?.logoUrl ?? ""}
    />
  );

  if (business) {
    return (
      <form className="narrow" onSubmit={save}>
        <div className="stack">
          <div className="fields one">
            {name}
            <Choice label="Type" name="kind" defaultValue={kind}>
              {kinds.map((one) => (
                <option key={one.value} value={one.value}>
                  {one.name}
                </option>
              ))}
            </Choice>
            {taxId}
            {address}
            {logo}
          </div>
          <Alert>{problem}</Alert>
          <button className="button" disabled={busy}>
            Save
          </button>
        </div>
      </form>
    );
  }
  return (
    <form onSubmit={save}>
      <p className="soft">This is what clients see at the top of every invoice. You can change it later.</p>
      <fieldset>
        <legend>I’m a</legend>
        <div className="fields" style={{ gap: 12 }}>
          {kinds.map((one) => (
            <label className="card line kind" key={one.value} style={{ gap: 4 }}>
              <input className="unseen" type="radio" name="kind" value={one.value} defaultChecked={one.value === kind} />
              <b>{one.name}</b>
              <small>{one.hint}</small>
            </label>
          ))}
        </div>
      </fieldset>
      {name}
      {address}
      <div className="fields one">
        {taxId}
        {logo}
      </div>
      <Alert>{problem}</Alert>
      <button className="button" disabled={busy}>
        Create business
      </button>
    </form>
  );
}
