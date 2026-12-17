"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { requestJson } from "@/lib/client-api";

const copy = {
  login: { path: "login", button: "Sign in" },
  signup: { path: "signup", button: "Create account" },
  verify: { path: "verify-email", button: "Verify email" },
  forgot: { path: "forgot-password", button: "Send reset link" },
  reset: { path: "reset-password", button: "Save password" },
} as const;

export function AuthForm({ mode }: { mode: keyof typeof copy }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [verifyEmail, setVerifyEmail] = useState("");

  useEffect(() => {
    if (mode === "verify") setVerifyEmail(sessionStorage.getItem("majemu-verification-email") ?? "");
    if (mode === "reset") {
      const token = new URLSearchParams(location.hash.slice(1)).get("token");
      if (token) {
        setResetToken(token);
        history.replaceState(history.state, "", location.pathname + location.search);
      }
    }
  }, [mode]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    setMessage("");
    const data = Object.fromEntries(new FormData(event.currentTarget));

    try {
      const result = await requestJson<{ message: string }>(`/api/auth/${copy[mode].path}`, { method: "POST", body: data });
      if (mode === "login") {
        router.replace("/pilot");
        router.refresh();
      } else if (mode === "signup") {
        sessionStorage.setItem("majemu-verification-email", String(data.email));
        router.push("/verify-email");
      } else {
        if (mode === "verify") sessionStorage.removeItem("majemu-verification-email");
        setMessage(result.message);
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "The request failed.");
    } finally {
      setPending(false);
    }
  }

  const newPassword = mode === "signup" || mode === "reset";
  return <>
    <form onSubmit={submit}>
      {mode === "signup" && <label>Name<input name="name" autoComplete="name" required maxLength={100} /></label>}
      {mode === "verify" ? (
        <label>Email<input name="email" type="email" autoComplete="email" required value={verifyEmail}
          onChange={(event) => setVerifyEmail(event.target.value)} /></label>
      ) : mode !== "reset" && <label>Email<input name="email" type="email" autoComplete="email" required /></label>}
      {mode === "verify" && <label>Six-digit code<input name="code" required inputMode="numeric" pattern="[0-9]{6}" autoComplete="one-time-code" /></label>}
      {mode === "reset" && resetToken && <input name="token" type="hidden" value={resetToken} />}
      {mode === "reset" && !resetToken && <label>Reset token<input name="token" autoComplete="off" required /></label>}
      {mode !== "forgot" && <label>{newPassword ? "New password" : "Password"}<input name="password" type="password"
        autoComplete={newPassword ? "new-password" : "current-password"} minLength={12} maxLength={72} required /></label>}
      <button disabled={pending}>{pending ? "Submitting…" : copy[mode].button}</button>
    </form>
    {message && <p role="status">{message} {(mode === "verify" || mode === "reset") && <Link href="/login">Go to sign in</Link>}</p>}
    {error && <p role="alert">{error}</p>}
    {mode === "login" && <p><Link href="/signup">Create account</Link>{" · "}<Link href="/forgot-password">Forgot password</Link>{" · "}
      <a href="/api/auth/signin?callbackUrl=%2Fpilot">Google or Apple sign-in</a></p>}
    {mode === "signup" && <p><Link href="/verify-email">Enter a verification code</Link></p>}
  </>;
}
