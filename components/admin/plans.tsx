"use client";

import { useState } from "react";
import { Icon } from "@/components/admin/icons";
import { Alert, AreaField, Field, IconButton, Modal } from "@/components/admin/kit";
import { Problem, useChange } from "@/components/dash/kit";
import { counted } from "@/lib/admin/display";
import { requestJson } from "@/lib/client-api";
import { naira, type Plan } from "@/lib/plans";

export const PlanCards = ({ plans }: { plans: (Plan & { subscribers: number })[] }) => (
  <ul className="plan-cards">
    {plans.map((plan) => (
      <PlanCard key={plan.key} plan={plan} />
    ))}
  </ul>
);

function PlanCard({ plan }: { plan: Plan & { subscribers: number } }) {
  const [open, setOpen] = useState(false);
  const { name, summary, price, features, subscribers } = plan;
  return (
    <li>
      <div className="whose">
        <h2>{name}</h2>
        <IconButton name="pen" label={`Change ${name}`} data-tip="Change" onClick={() => setOpen(true)} />
      </div>
      <p>{summary}</p>
      <p className="cost">
        {price === null ? (
          "No price yet"
        ) : (
          <>
            <b>{naira(price)}</b> a month
          </>
        )}
      </p>
      <ul>
        {features.map((feature) => (
          <li key={feature}>
            <Icon name="check" size={18} />
            {feature}
          </li>
        ))}
      </ul>
      <p className="took">{subscribers ? counted(subscribers, "subscriber") : "No subscribers yet"}</p>
      {open && <PlanForm plan={plan} onClose={() => setOpen(false)} />}
    </li>
  );
}

function PlanForm({ plan, onClose }: { plan: Plan; onClose: () => void }) {
  const { busy, problem, run } = useChange();
  const save = async (form: HTMLFormElement) => {
    const data = new FormData(form);
    const typed = String(data.get("price")).replace(/[₦,\s]/g, "");
    const saved = await run(async () => {
      if (typed && !/^\d+$/.test(typed)) throw new Problem("Enter the price in whole naira, such as 5,000.");
      const body = {
        name: data.get("name"),
        summary: data.get("summary"),
        price: typed ? Number(typed) : null,
        features: String(data.get("features")).split("\n").map((one) => one.trim()).filter(Boolean),
      };
      return (await requestJson<{ message: string }>(`/api/admin/plans/${plan.key}`, { method: "PUT", body })).message;
    });
    if (saved) onClose();
  };
  return (
    <Modal kind="ask" wide label={`Change ${plan.name}`} onClose={onClose}>
      <div className="whose">
        <h2>Change {plan.name}</h2>
        <IconButton name="close" label="Close" onClick={onClose} />
      </div>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void save(event.currentTarget);
        }}
      >
        <Field label="Price a month, in naira" name="price" inputMode="numeric" data-first defaultValue={plan.price?.toLocaleString("en-US") ?? ""} hint="Leave it empty until you decide. The website then says that the price is coming." />
        <Field label="Name" name="name" maxLength={24} defaultValue={plan.name} />
        <Field label="Who it’s for" name="summary" maxLength={80} defaultValue={plan.summary} />
        <AreaField label="Features, one on each line" name="features" rows={5} defaultValue={plan.features.join("\n")} />
        <Alert>{problem}</Alert>
        <p className="soft">Saving changes the pricing page on the website straight away. It charges nobody.</p>
        <button className="btn go" disabled={busy}>
          <Icon name="check" size={20} />
          Save
        </button>
      </form>
    </Modal>
  );
}
