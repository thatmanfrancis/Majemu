"use client";

import { useState, type FormEvent } from "react";
import { BankPick } from "@/components/dash/bank-pick";
import { Alert, Confirm, PageHead, Text, useChange } from "@/components/dash/kit";
import { banks } from "@/lib/banks";
import { requestJson } from "@/lib/client-api";

type Details = { bankName: string; bankCode: string; accountNumber: string; accountName: string };

export function BankCard({ bank, connected, small }: { bank?: Details; connected: boolean; small?: boolean }) {
  return (
    <div className={small ? "bank small" : "bank"}>
      <div className="apart">
        <b>{bank?.bankName ?? "No account yet"}</b>
        <span className="status">{!bank ? "Off" : connected ? "Connected" : "On"}</span>
      </div>
      <div>
        <p className="big">{(bank?.accountNumber ?? "0000000000").replace(/^(\d{4})(\d{3})(\d{3})$/, "$1 $2 $3")}</p>
        <p style={{ marginTop: 8 }}>{bank?.accountName ?? "Add one so clients can pay you"}</p>
      </div>
    </div>
  );
}

export function Bank({
  endpoint,
  customer,
  bank,
  connected,
  pending,
  monoKey,
}: {
  endpoint: string;
  customer: { name: string; email: string };
  bank?: Details;
  connected: boolean;
  pending: boolean;
  monoKey?: string;
}) {
  const { busy, problem, run, setProblem } = useChange();
  const [opening, setOpening] = useState(false);
  const [asking, setAsking] = useState<Details | "off">();
  const [picked, setPicked] = useState({ name: bank?.bankName ?? "", code: bank?.bankCode ?? "" });
  // An account saved before there was a list can hold a name that isn't on it.
  const [typing, setTyping] = useState(Boolean(bank) && !banks.some(({ name }) => name === bank?.bankName));

  const put = async (details: Details | null) => {
    const saved = await run(async () => {
      await requestJson(endpoint, { method: "PUT", body: details });
      return details ? "Saved. New invoices show this account." : "Turned off. New invoices won’t show an account.";
    });
    if (saved) setAsking(undefined);
  };
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const typed = Object.fromEntries([...new FormData(event.currentTarget)].map(([name, value]) => [name, String(value).trim()])) as Partial<Details>;
    const details = { bankName: picked.name, bankCode: picked.code, ...typed } as Details;
    setProblem("");
    if (connected || pending) setAsking(details);
    else void put(details);
  };

  const finish = (code?: string) =>
    run(async () => {
      const { connected: ready } = await requestJson<{ connected?: boolean }>(`${endpoint}/connect`, { method: "POST", body: code ? { code } : {} });
      return ready ? "Connected. We’ll watch for transfers." : "Mono isn’t ready yet. Check again in a few minutes.";
    });
  async function connect() {
    setOpening(true);
    setProblem("");
    try {
      const { default: Connect } = await import("@mono.co/connect.js");
      const widget = new Connect({
        key: monoKey!,
        scope: "auth",
        data: { customer },
        reference: crypto.randomUUID(),
        onLoad: () => widget.open(),
        onSuccess: ({ code }) => void finish(code),
        onClose: () => setOpening(false),
      });
      widget.setup();
    } catch {
      setOpening(false);
      setProblem("Mono didn’t open. Check your connection and try again.");
    }
  }

  return (
    <>
      <PageHead title="Bank account" lead="Clients see this on your invoice when they choose to pay." back={{ name: "Settings", href: "/desk/settings" }} />
      <div className="beside even">
        <div className="stack">
          <BankCard bank={bank} connected={connected} />
          {bank && (
            <button type="button" className="light" disabled={busy} onClick={() => (setProblem(""), setAsking("off"))}>
              Turn it off
            </button>
          )}
        </div>
        <form onSubmit={save}>
          <div className="stack">
            <div className="fields">
              {typing ? (
                <>
                  <Text label="Bank name" name="bankName" required maxLength={100} placeholder="Zenith Bank" defaultValue={picked.name} />
                  <Text
                    label="Bank code"
                    name="bankCode"
                    inputMode="numeric"
                    required
                    pattern="[0-9]{3,6}"
                    title="3 to 6 numbers"
                    placeholder="057"
                    defaultValue={picked.code}
                  />
                  <button type="button" className="link wide" onClick={() => (setTyping(false), setPicked({ name: "", code: "" }))}>
                    Pick from the list instead
                  </button>
                </>
              ) : (
                <BankPick
                  name={picked.name}
                  onPick={(one) => {
                    setPicked({ name: one?.name ?? "", code: one?.code ?? "" });
                    setTyping(!one);
                  }}
                />
              )}
              <Text
                wide
                label="Account number"
                name="accountNumber"
                inputMode="numeric"
                required
                maxLength={10}
                autoComplete="off"
                pattern="[0-9]{10}"
                title="10 numbers"
                placeholder="2012345678"
                defaultValue={bank?.accountNumber}
              />
              <Text wide label="Account name" name="accountName" required maxLength={120} placeholder="Okafor Studio" defaultValue={bank?.accountName} />
            </div>
            {!asking && <Alert>{problem}</Alert>}
            <button className="button" disabled={busy}>
              Save account
            </button>
          </div>
        </form>
      </div>
      <section className="card black foot" style={{ flexDirection: "row" }}>
        {connected ? (
          <>
            <div>
              <h2>We’re watching for transfers</h2>
              <p style={{ marginTop: 10 }}>
                This account is connected through Mono. When a transfer matches an invoice, we mark it paid and send the receipt. If we’re not sure, we ask you.
              </p>
            </div>
            <span className="status">Connected</span>
          </>
        ) : pending ? (
          <>
            <div>
              <h2>Almost connected</h2>
              <p style={{ marginTop: 10 }}>Mono is still confirming your account. This can take a few minutes. Your invoices work as usual while you wait.</p>
            </div>
            <button type="button" className="light" disabled={busy} onClick={() => finish()}>
              Check again
            </button>
          </>
        ) : (
          <>
            <div>
              <h2>Let us check for you</h2>
              <p style={{ marginTop: 10 }}>
                {monoKey
                  ? "Connect this account through Mono and Majemu looks for each transfer, so you don’t have to open your bank app. We can see transfers. We can’t move money."
                  : "Soon you can connect this account and Majemu will look for each transfer itself. Until then, you confirm the ones your clients report."}
              </p>
            </div>
            {monoKey && (
              <button type="button" className="light" disabled={busy || opening} onClick={connect}>
                Connect with Mono
              </button>
            )}
          </>
        )}
      </section>
      {asking && (
        <Confirm
          title={asking === "off" ? "Turn it off?" : "Change the account?"}
          yes={asking === "off" ? "Turn it off" : "Change it"}
          busy={busy}
          problem={problem}
          onClose={() => setAsking(undefined)}
          onYes={() => put(asking === "off" ? null : asking)}
        >
          {asking === "off" ? "New invoices won’t show where to pay. " : "New invoices show the new account. "}
          Invoices you’ve already shared keep the old one.
          {(connected || pending) && " This also disconnects Mono, so you’d connect again."}
        </Confirm>
      )}
    </>
  );
}
