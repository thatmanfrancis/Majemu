"use client";

import { useState, type FormEvent } from "react";
import { ideaLength } from "@/validations/community";

/** One line for an idea that isn't on the page yet. */
export function SuggestIdea() {
  const [title, setTitle] = useState("");
  const [state, setState] = useState<"writing" | "sending" | "sent">("writing");
  const [error, setError] = useState("");
  const ready = title.trim().length >= ideaLength.min;

  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (!ready || state === "sending") return;
    setState("sending");
    setError("");
    const response = await fetch("/api/community/ideas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: title.trim() }),
    }).catch(() => null);
    if (response?.ok) return setState("sent");
    const answer = await response?.json().catch(() => null);
    setError(answer?.message ?? "That didn’t go through. Check your connection and try again.");
    setState("writing");
  };

  if (state === "sent")
    return (
      <div className="heard" role="status">
        <b>“{title.trim()}”</b>
        <p>Got it. We read every idea before it joins the others.</p>
        <button
          type="button"
          onClick={() => {
            setTitle("");
            setState("writing");
          }}
        >
          Suggest another
        </button>
      </div>
    );
  return (
    <form className="wish" onSubmit={send}>
      <label htmlFor="wish">I wish Majemu could</label>
      <div>
        <input
          id="wish"
          maxLength={ideaLength.max}
          placeholder="send invoices in dollars"
          autoComplete="off"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
        <button className="btn dark" disabled={!ready || state === "sending"}>
          {state === "sending" ? "Sending" : "Suggest it"}
        </button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
