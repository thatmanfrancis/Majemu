"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ClientSheet, Mark } from "@/components/client-sheet";
import { Icon } from "@/components/dash/icons";
import { explain, requestJson } from "@/lib/client-api";
import { money } from "@/lib/dash/display";

type Transfer = {
  account: { bankName: string; accountNumber: string; accountName: string };
  reference: string;
  amount: string;
  state: "AWAITING_TRANSFER" | "AWAITING_CONFIRMATION" | "CONFIRMED";
};
type Scope = "NEXT_INSTALLMENT" | "FULL_BALANCE";

/** Shows a client where to send the money, and lets them say when they have sent it. */
export function TransferForm({ token, seller, nextAmount, balance, reported, emailsReceipts, receipt }: {
  token: string;
  seller: string;
  /** The part to pay now. Null when the business hasn't opened the next part. */
  nextAmount: string | null;
  balance: string;
  /** Amounts the client said they sent, which the business hasn't confirmed. */
  reported: string[];
  emailsReceipts: boolean;
  /** The receipt for the latest payment. */
  receipt?: string;
}) {
  const router = useRouter();
  const [transfer, setTransfer] = useState<Transfer>();
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState(false);
  const [problem, setProblem] = useState("");
  const base = `/api/public/invoices/${token}/checkout`;
  const close = () => {
    setTransfer(undefined);
    setProblem("");
    router.refresh();
  };

  async function run(change: () => Promise<void>) {
    setBusy(true);
    setProblem("");
    try {
      await change();
    } catch (error) {
      setProblem(explain(error));
    } finally {
      setBusy(false);
    }
  }
  const begin = (scope: Scope) =>
    run(async () => {
      setChecked(false);
      setTransfer(await requestJson<Transfer>(base, { method: "POST", body: { scope } }));
    });
  const report = (current: Transfer, check: boolean) =>
    run(async () => {
      const { state } = await requestJson<Pick<Transfer, "state">>(`${base}/report`, { method: "POST", body: { reference: current.reference, check } });
      setTransfer({ ...current, state });
      setChecked(check);
      router.refresh();
    });

  const failed = problem && !transfer && <p role="alert">{problem}</p>;
  const sent = (amount: string) => reported.includes(amount);
  return (
    <>
      {!nextAmount && failed}
      {nextAmount && (
        <div className="act">
          {failed}
          <button type="button" className="main" disabled={busy} onClick={() => begin(nextAmount === balance ? "FULL_BALANCE" : "NEXT_INSTALLMENT")}>
            {sent(nextAmount) ? "See your transfer" : `Pay ${money(nextAmount)}`}
          </button>
        </div>
      )}
      {nextAmount !== balance && (
        <button type="button" className="all" disabled={busy} onClick={() => begin("FULL_BALANCE")}>
          {sent(balance) ? "See your transfer" : `${nextAmount ? "Or pay everything" : "Pay the rest early"}, ${money(balance)}`}
        </button>
      )}
      {transfer && (
        <ClientSheet title="Pay by bank transfer" onClose={close}>
          {transfer.state === "AWAITING_TRANSFER" && (
            <>
              <h2>Send {money(transfer.amount)}</h2>
              <p>From any bank app, to this account.</p>
              <dl>
                <Fact name={transfer.account.bankName} value={transfer.account.accountNumber} copy="account number" />
                <Fact name="Account name" value={transfer.account.accountName} />
                <Fact name="Write this as the narration" value={transfer.reference} copy="narration" />
              </dl>
              <p className="note">The narration tells {seller} the money is from you, so please don’t leave it out.</p>
              {problem && <p role="alert">{problem}</p>}
              <button type="button" className="main" disabled={busy} onClick={() => report(transfer, false)}>
                I’ve sent it
              </button>
            </>
          )}
          {transfer.state === "AWAITING_CONFIRMATION" && (
            <>
              <Mark waiting />
              <h2>{seller} knows</h2>
              <p>
                They’ll check for your {money(transfer.amount)} and confirm it. Your receipt will show here
                {emailsReceipts ? ", and we’ll email it to you too." : "."}
              </p>
              <dl>
                <Fact name="You sent" value={money(transfer.amount)} />
                <Fact name="With the narration" value={transfer.reference} />
              </dl>
              {problem && <p role="alert">{problem}</p>}
              {checked && !problem && <p role="status">Not confirmed yet. Bank transfers can take a little while.</p>}
              <button type="button" className="main" onClick={close}>
                Done
              </button>
              {!checked && (
                <button type="button" className="quiet" disabled={busy} onClick={() => report(transfer, true)}>
                  Check if it has arrived
                </button>
              )}
            </>
          )}
          {transfer.state === "CONFIRMED" && (
            <>
              <Mark />
              <h2>Your {money(transfer.amount)} arrived</h2>
              <p>{seller} has it. Thank you.</p>
              {receipt && (
                <Link className="main" href={receipt}>
                  See your receipt
                </Link>
              )}
              <button type="button" className={receipt ? "quiet" : "main"} onClick={close}>
                Done
              </button>
            </>
          )}
        </ClientSheet>
      )}
    </>
  );
}

function Fact({ name, value, copy }: { name: string; value: string; copy?: string }) {
  const [said, setSaid] = useState<string>();
  return (
    <div>
      <dt>{name}</dt>
      <dd>{value}</dd>
      {copy && (
        <button
          type="button"
          aria-label={`Copy the ${copy}`}
          onClick={async () => {
            setSaid(await navigator.clipboard.writeText(value).then(() => "Copied", () => "Hold to copy"));
            setTimeout(() => setSaid(undefined), 2500);
          }}
        >
          <Icon name={said === "Copied" ? "check" : "copy"} size={17} />
          <span aria-live="polite">{said ?? "Copy"}</span>
        </button>
      )}
    </div>
  );
}
