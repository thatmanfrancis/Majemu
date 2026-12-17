"use client";

import { useState, type FormEvent } from "react";
import { requestJson } from "@/lib/client-api";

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

  return <form onSubmit={submit}>
    <label>Name<input name="name" autoComplete="name" required maxLength={120} /></label>
    <label>Email<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
    <label>Where will you use Majemu?<input name="country" autoComplete="country-name" placeholder="Nigeria" required maxLength={100} /></label>
    <label>Who are you invoicing as?
      <select name="role" required defaultValue="">
        <option value="" disabled>Select one</option>
        <option value="FREELANCER">Freelancer</option>
        <option value="AGENCY">Agency</option>
        <option value="BUSINESS">Business or organization</option>
        <option value="OTHER">Other</option>
      </select>
    </label>
    <label>What would you use Majemu for?<textarea name="useCase" required minLength={3} maxLength={500} rows={4} /></label>
    <button disabled={pending}>{pending ? "Joining…" : "Join waitlist"}</button>
    {message && <p role="status">{message}</p>}
    {error && <p role="alert">{error}</p>}
  </form>;
}
