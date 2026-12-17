"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { requestJson } from "@/lib/client-api";
import { formatMinorUnits } from "@/lib/format-money";

type Transfer = {
  account: { bankName: string; accountNumber: string; accountName: string };
  reference: string;
  amount: string;
  state: "AWAITING_TRANSFER" | "AWAITING_CONFIRMATION" | "CONFIRMED";
};

export function TransferForm({ token, payable, nextAmount, balance, currency }: {
  token: string; payable: boolean; nextAmount: string | null; balance: string; currency: string;
}) {
  const router = useRouter();
  const [transfer, setTransfer] = useState<Transfer>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const base = `/api/public/invoices/${token}`;

  useEffect(() => {
    function reportOpen() {
      if (document.visibilityState === "visible") {
        void fetch(`${base}/open`, { method: "POST", keepalive: true }).catch(() => undefined);
      }
    }
    reportOpen();
    document.addEventListener("visibilitychange", reportOpen);
    return () => document.removeEventListener("visibilitychange", reportOpen);
  }, [base]);

  async function begin(scope: "NEXT_INSTALLMENT" | "FULL_BALANCE") {
    setPending(true);
    setError("");
    try {
      setTransfer(await requestJson<Transfer>(`${base}/checkout`, { method: "POST", body: { scope } }));
    } catch (error) {
      setError(error instanceof Error ? error.message : "Bank details are unavailable.");
    } finally {
      setPending(false);
    }
  }

  async function report() {
    if (!transfer) return;
    setPending(true);
    setError("");
    try {
      const { state } = await requestJson<{ state: Transfer["state"] }>(`${base}/checkout/report`, {
        method: "POST", body: { reference: transfer.reference, check: transfer.state === "AWAITING_CONFIRMATION" },
      });
      setTransfer({ ...transfer, state });
      router.refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : "The transfer could not be reported.");
    } finally {
      setPending(false);
    }
  }

  if (!payable) return null;
  return <section className="no-print">
    <h2>Pay by bank transfer</h2>
    <div className="actions">
      {nextAmount && nextAmount !== balance && <button disabled={pending} onClick={() => void begin("NEXT_INSTALLMENT")}>Pay installment ({formatMinorUnits(nextAmount, currency)})</button>}
      <button disabled={pending} onClick={() => void begin("FULL_BALANCE")}>Pay full balance ({formatMinorUnits(balance, currency)})</button>
    </div>
    {transfer && <>
      <p>Transfer from your bank app. Enter the reference exactly as shown in the narration.</p>
      <dl><dt>Bank</dt><dd>{transfer.account.bankName}</dd><dt>Account name</dt><dd>{transfer.account.accountName}</dd>
        <dt>Account number</dt><dd>{transfer.account.accountNumber}</dd><dt>Reference</dt><dd>{transfer.reference}</dd>
        <dt>Amount</dt><dd>{formatMinorUnits(transfer.amount, currency)}</dd></dl>
      {transfer.state !== "CONFIRMED" && <button disabled={pending} onClick={() => void report()}>
        {transfer.state === "AWAITING_CONFIRMATION" ? "Check confirmation" : "I’ve transferred"}
      </button>}
      {transfer.state === "AWAITING_CONFIRMATION" && <p role="status">Awaiting bank confirmation.</p>}
      {transfer.state === "CONFIRMED" && <p role="status">Transfer confirmed.</p>}
    </>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
