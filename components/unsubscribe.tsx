"use client";

import { useState } from "react";

/** Asks first, because mail scanners open every link and would unsubscribe people who never pressed anything. */
export function Unsubscribe({ token }: { token: string }) {
  const [state, setState] = useState<"ask" | "busy" | "done" | "failed">("ask");
  const stop = async () => {
    setState("busy");
    const response = await fetch(`/api/public/unsubscribe?t=${encodeURIComponent(token)}`, { method: "POST" }).catch(() => null);
    setState(response?.ok ? "done" : "failed");
  };
  if (state === "done")
    return (
      <div role="status">
        <h1>You’re unsubscribed.</h1>
        <p>We won’t send you news about Majemu again. You’ll still get emails you need, such as invoices and receipts.</p>
      </div>
    );
  return (
    <div>
      <h1>Stop emails from Majemu?</h1>
      <p>You won’t get news about Majemu any more. You’ll still get emails you need, such as invoices and receipts.</p>
      <p role="alert">{state === "failed" && "That didn’t work. Check your connection and try again."}</p>
      <button type="button" className="btn dark" disabled={state === "busy"} onClick={stop}>
        {state === "busy" ? "Stopping…" : "Unsubscribe"}
      </button>
    </div>
  );
}
