"use client";

import type { ReactNode } from "react";
import { Icon } from "@/components/admin/icons";
import { Alert, Field, SelectField } from "@/components/admin/kit";
import { useChange } from "@/components/dash/kit";
import { requestJson } from "@/lib/client-api";
import { senderNameLength, type SettingsChange } from "@/validations/admin";

const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <fieldset>
    <legend>{title}</legend>
    <div className="pair">{children}</div>
  </fieldset>
);

export function SettingsForm({ settings }: { settings: SettingsChange }) {
  const { busy, problem, run } = useChange();
  const save = (form: HTMLFormElement) =>
    run(async () => (await requestJson<{ message: string }>("/api/admin/settings", { method: "PUT", body: Object.fromEntries(new FormData(form)) })).message);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void save(event.currentTarget);
      }}
    >
      <Group title="Emails">
        <Field
          label="Name on our emails"
          name="senderName"
          required
          maxLength={senderNameLength}
          defaultValue={settings.senderName}
          hint="People see this name in their inbox."
        />
        <Field
          label="Majemu’s contact address"
          name="contactEmail"
          type="email"
          required
          maxLength={254}
          defaultValue={settings.contactEmail}
          hint="It’s on the website, in the policies and in the app. Replies that come to Majemu go here too."
        />
        <SelectField
          label="Customers’ replies go to"
          name="repliesTo"
          defaultValue={settings.repliesTo}
          hint="Replies to invoices, quotes, reminders and receipts. If they go to the business, its customers can see the email its owner signs in with."
        >
          <option value="MAJEMU">Majemu</option>
          <option value="BUSINESS">The business</option>
        </SelectField>
      </Group>
      <Group title="Limits in 24 hours">
        <Field
          label="Campaign emails"
          name="campaignEmailsADay"
          type="number"
          required
          min={1}
          max={1000}
          defaultValue={settings.campaignEmailsADay}
          hint="Resend’s free plan sends 100 emails a day in all. Leave room for sign-in codes and invoices."
        />
        <Field
          label="Invoice emails for each business"
          name="invoiceEmailsADay"
          type="number"
          required
          min={1}
          max={500}
          defaultValue={settings.invoiceEmailsADay}
          hint="Stops one business from using Majemu to send spam."
        />
      </Group>
      <Group title="Business details">
        <Field label="Registered name (optional)" name="legalName" maxLength={200} defaultValue={settings.legalName} hint="The terms and privacy policy say who runs Majemu once this is filled." />
        <Field label="CAC number (optional)" name="registration" maxLength={200} defaultValue={settings.registration} hint="Shows in the policies with the name and address." />
        <Field label="Street address (optional)" name="address" maxLength={200} defaultValue={settings.address} hint="Shows in the policies, and under campaigns and messages." />
      </Group>
      <Alert>{problem}</Alert>
      <button className="btn go" disabled={busy}>
        <Icon name="check" size={20} />
        Save
      </button>
    </form>
  );
}
