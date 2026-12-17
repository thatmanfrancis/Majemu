"use client";

import { useEffect, useState, type FormEvent } from "react";
import { requestJson } from "@/lib/client-api";

type Bank = { bankName: string; bankCode: string; accountNumber: string; accountName: string };
type BankStatus = { bankTransferDetails?: Bank | null; connected?: boolean; pending?: boolean; message?: string };

export function PilotBank({ base, customer }: { base: string; customer: { name: string; email: string } }) {
  const [status, setStatus] = useState<BankStatus>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const endpoint = `${base}/bank-transfer`;
  const publicKey = process.env.NEXT_PUBLIC_MONO_PUBLIC_KEY;

  useEffect(() => {
    let canceled = false;
    requestJson<BankStatus>(endpoint).then((result) => {
      if (!canceled) setStatus(result);
    }).catch((error: Error) => { if (!canceled) setError(error.message); });
    return () => { canceled = true; };
  }, [endpoint]);

  async function finishConnection(code?: string) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await requestJson<BankStatus>(`${endpoint}/connect`, {
        method: "POST", body: code ? { code } : {},
      });
      setStatus((previous) => ({ ...previous, ...result, pending: !result.connected && result.pending }));
      setMessage(result.message ?? "Bank account connected.");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Bank connection failed.");
      const latest = await requestJson<BankStatus>(endpoint).catch(() => null);
      if (latest) setStatus(latest);
    } finally {
      setBusy(false);
    }
  }

  async function openWidget() {
    if (!publicKey || !customer.email) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const { default: Connect } = await import("@mono.co/connect.js");
      const widget = new Connect({
        key: publicKey, scope: "auth",
        data: { customer: { name: customer.name || customer.email.split("@")[0], email: customer.email } },
        reference: crypto.randomUUID(),
        onLoad: () => widget.open(),
        onSuccess: ({ code }) => { void finishConnection(code); },
        onClose: () => setBusy(false),
      });
      widget.setup();
    } catch {
      setBusy(false);
      setError("Mono Connect could not open. Try again.");
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError("");
    setMessage("");
    try {
      setStatus(await requestJson<BankStatus>(endpoint, { method: "PUT", body: data }));
      setMessage("Receiving details saved for future invoices. Connect the bank to enable verification.");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not save bank details.");
    } finally {
      setBusy(false);
    }
  }

  const bank = status?.bankTransferDetails;
  return <section>
    <h2>Receiving bank account</h2>
    {publicKey?.startsWith("test_") && <p>Mono sandbox. Use a sandbox account and simulated transactions.</p>}
    {status?.connected && <p role="status">Bank account connected for verification.</p>}
    <div className="actions">
      {publicKey && customer.email && <button type="button" onClick={() => void openWidget()} disabled={busy}>{busy ? "Working…" : "Connect with Mono"}</button>}
      {status?.pending && <button type="button" onClick={() => void finishConnection()} disabled={busy}>Check connection</button>}
    </div>
    <details open={!publicKey}>
      <summary>Enter bank details manually</summary>
      <form onSubmit={save} key={bank ? JSON.stringify(bank) : "empty"}>
        <label>Bank name<input name="bankName" defaultValue={bank?.bankName} required /></label>
        <label>Bank code<input name="bankCode" inputMode="numeric" pattern="[0-9]{3,6}" defaultValue={bank?.bankCode} required /></label>
        <label>Account number<input name="accountNumber" inputMode="numeric" pattern="[0-9]{10}" defaultValue={bank?.accountNumber} required /></label>
        <label>Account name<input name="accountName" defaultValue={bank?.accountName} required /></label>
        <button disabled={busy}>Save bank details</button>
      </form>
    </details>
    {bank && <p>Receiving account: {bank.bankName}, {bank.accountName}, {bank.accountNumber}</p>}
    {message && <p role="status">{message}</p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
