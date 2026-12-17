"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { requestJson } from "@/lib/client-api";
import { formatMinorUnits } from "@/lib/format-money";
import { PilotBank } from "./pilot-bank";
import { PilotInvoiceForm } from "./pilot-invoice-form";

type Workspace = { id: string; name: string; currency: string; defaultVatPct: string; role: "OWNER" | "ADMIN" | "STAFF" };
type Client = { id: string; name: string };
type Invoice = { id: string; number: string; status: string; total: string; currency: string };

export function PilotWorkspace({ customer }: { customer: { name: string; email: string } }) {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspaceId, setWorkspaceId] = useState("");
  const [clients, setClients] = useState<Client[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [shares, setShares] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const base = `/api/workspaces/${workspaceId}`;
  const active = workspaces.find(({ id }) => id === workspaceId);
  const canManage = active && active.role !== "STAFF";

  const refreshWorkspaces = useCallback(async () => {
    const result = await requestJson<{ workspaces: Workspace[] }>("/api/workspaces");
    setWorkspaces(result.workspaces);
    setWorkspaceId((selected) => selected || result.workspaces[0]?.id || "");
  }, []);

  const refreshRecords = useCallback(async () => {
    if (!workspaceId) return;
    const [clientData, invoiceData] = await Promise.all([
      requestJson<{ clients: Client[] }>(`${base}/clients`),
      requestJson<{ invoices: Invoice[] }>(`${base}/invoices`),
    ]);
    setClients(clientData.clients);
    setInvoices(invoiceData.invoices);
  }, [base, workspaceId]);

  useEffect(() => { void refreshWorkspaces().catch((error: Error) => setError(error.message)); }, [refreshWorkspaces]);
  useEffect(() => {
    let canceled = false;
    if (!workspaceId) return;
    const records = Promise.all([
      requestJson<{ clients: Client[] }>(`${base}/clients`),
      requestJson<{ invoices: Invoice[] }>(`${base}/invoices`),
    ]);
    void records.then(([clientData, invoiceData]) => {
      if (!canceled) { setClients(clientData.clients); setInvoices(invoiceData.invoices); }
    }).catch((error: Error) => { if (!canceled) setError(error.message); });
    return () => { canceled = true; };
  }, [base, workspaceId]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setMessage("");
    try { await action(); } catch (error) {
      setError(error instanceof Error ? error.message : "The request failed.");
    } finally { setBusy(false); }
  }

  function createWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    void run(async () => {
      const { workspace } = await requestJson<{ workspace: Workspace }>("/api/workspaces", { method: "POST", body: data });
      form.reset();
      await refreshWorkspaces();
      setClients([]);
      setInvoices([]);
      setWorkspaceId(workspace.id);
      setMessage("Workspace created.");
    });
  }

  function createClient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    void run(async () => {
      await requestJson(`${base}/clients`, { method: "POST", body: { name: data.get("name"), email: data.get("email") || undefined } });
      form.reset();
      await refreshRecords();
      setMessage("Client added.");
    });
  }

  function saveInvoice(draft: object, reset: () => void) {
    void run(async () => {
      const { invoice } = await requestJson<{ invoice: Invoice }>(`${base}/invoices`, { method: "POST", body: draft });
      reset();
      await refreshRecords();
      setMessage(`Invoice ${invoice.number} saved.`);
    });
  }

  function publish(id: string) {
    void run(async () => {
      const { publicPath } = await requestJson<{ publicPath: string }>(`${base}/invoices/${id}/publish`, { method: "POST" });
      setShares((current) => ({ ...current, [id]: publicPath.replace("/api/public/invoices/", "/invoice/") }));
      await refreshRecords();
      setMessage("Share link ready.");
    });
  }

  return <>
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    <section>
      <h2>Workspaces</h2>
      {workspaces.length > 0 && <label>Current workspace<select value={workspaceId} disabled={busy} onChange={(event) => {
        setWorkspaceId(event.target.value); setClients([]); setInvoices([]);
      }}>{workspaces.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>}
      <details open={workspaces.length === 0}>
        <summary>Create a workspace</summary>
        <form onSubmit={createWorkspace}>
          <label>Billing name<input name="name" required maxLength={120} /></label>
          <label>Billing address<textarea name="address" required maxLength={500} /></label>
          <label>Workspace type<select name="workspaceType"><option value="FREELANCER">Freelancer</option><option value="ORGANIZATION">Organization</option></select></label>
          <button disabled={busy}>Create workspace</button>
        </form>
      </details>
    </section>

    {active?.role === "OWNER" && <PilotBank key={workspaceId} base={base} customer={customer} />}
    {canManage && <>
      <section><h2>Add a client</h2>
        <form onSubmit={createClient}>
          <label>Client name<input name="name" required maxLength={120} /></label>
          <label>Client email<input name="email" type="email" /></label>
          <button disabled={busy}>Add client</button>
        </form>
      </section>
      <section><h2>Create invoice draft</h2>
        {clients.length === 0 ? <p>Add a client first.</p> :
          <PilotInvoiceForm key={workspaceId} clients={clients} currency={active.currency} taxPct={active.defaultVatPct ?? "0"} busy={busy} onSave={saveInvoice} />}
      </section>
    </>}
    {active && <section><h2>Invoices and quotes</h2>
      {invoices.length === 0 ? <p>No documents in this workspace.</p> : <ul>{invoices.map((invoice) => <li key={invoice.id}>
        <p>{invoice.number} · {invoice.status.replace("_", " ")} · {formatMinorUnits(invoice.total, invoice.currency)}</p>
        <div className="actions">
          {canManage && invoice.status !== "VOID" && <button disabled={busy} onClick={() => publish(invoice.id)}>
            {invoice.status === "DRAFT" ? "Publish" : "Get share link"}
          </button>}
          {shares[invoice.id] && <Link href={shares[invoice.id]}>Open share link</Link>}
        </div>
      </li>)}</ul>}
    </section>}
  </>;
}
