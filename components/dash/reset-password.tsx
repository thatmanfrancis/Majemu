"use client";

import { useState } from "react";
import { Alert, useChange } from "@/components/dash/kit";
import { requestJson } from "@/lib/client-api";

/** `signInWith` is Google or Apple, for someone who has no password here. */
export function ResetPassword({ email, signInWith }: { email: string; signInWith?: string }) {
  const { busy, problem, run } = useChange();
  const [sent, setSent] = useState(false);
  const send = async () => {
    const done = await run(async () => {
      await requestJson("/api/auth/forgot-password", { method: "POST", body: { email } });
    });
    if (done) setSent(true);
  };
  if (signInWith) {
    return (
      <span>
        <b>Password</b>
        <small>You sign in with {signInWith}, so you don’t have a Majemu password.</small>
      </span>
    );
  }
  return (
    <>
      <div className="apart fall">
        <span>
          <b>Password</b>
          <small>{sent ? `Check ${email} for the link.` : "We’ll email you a link to set a new one."}</small>
        </span>
        <button type="button" className="light" disabled={busy || sent} onClick={send}>
          {sent ? "Link sent" : "Reset password"}
        </button>
      </div>
      <Alert>{problem}</Alert>
    </>
  );
}
