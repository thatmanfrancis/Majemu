"use client";

import { useState, type FormEvent } from "react";
import { requestJson } from "@/lib/client-api";

const fieldClass = "w-full rounded-md border border-neutral-300 bg-white text-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black";

export function WaitlistForm() {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setPending(true);
    setError("");
    setMessage("");
    try {
      const data = Object.fromEntries(new FormData(form));
      const reply = await requestJson<{ message: string }>("/api/waitlist", { method: "POST", body: data });
      setMessage(reply.message);
      form.reset();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Couldn't join the waitlist.");
    } finally {
      setPending(false);
    }
  }

  return <form onSubmit={submit} className="grid max-w-none gap-3 text-sm">
    <label>Name<input className={fieldClass} name="name" autoComplete="name" required maxLength={120} /></label>
    <label>Email<input className={fieldClass} name="email" type="email" autoComplete="email" required maxLength={254} /></label>
    <label>Where will you use Majemu?<input className={fieldClass} name="country" autoComplete="country-name" placeholder="Nigeria" required maxLength={100} /></label>
    <label>Who are you invoicing as?
      <select className={fieldClass} name="role" required defaultValue="">
        <option value="" disabled>Select one</option>
        <option value="FREELANCER">Freelancer</option>
        <option value="AGENCY">Agency</option>
        <option value="BUSINESS">Business or organization</option>
        <option value="OTHER">Other</option>
      </select>
    </label>
    <label>What would you use Majemu for?<textarea className={fieldClass} name="useCase" required minLength={3} maxLength={500} rows={4} /></label>
    <button className="w-full cursor-pointer rounded-md border-0 bg-black font-semibold text-white hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black disabled:cursor-wait disabled:bg-neutral-700" disabled={pending}>{pending ? "Joining…" : "Join waitlist"}</button>
    {message && <p role="status">{message}</p>}
    {error && <p role="alert">{error}</p>}
  </form>;
}
