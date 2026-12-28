"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ClientSheet, Mark } from "@/components/client-sheet";
import { explain, requestJson } from "@/lib/client-api";

/** Lets a client say yes to a quote. It asks once more first, because they can't take it back. */
export function AcceptQuote({ token, seller, price, accepted }: { token: string; seller: string; price: string; accepted: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState<"ask" | "done">();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function accept() {
    setBusy(true);
    setProblem("");
    try {
      await requestJson(`/api/public/invoices/${token}/accept`, { method: "POST" });
      setStep("done");
      router.refresh();
    } catch (error) {
      setProblem(explain(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {!accepted && (
        <div className="act">
          <button type="button" className="main" onClick={() => setStep("ask")}>
            Say yes to this price
          </button>
        </div>
      )}
      {step === "ask" && (
        <ClientSheet title="Say yes to this price" onClose={() => setStep(undefined)}>
          <h2>Say yes to {price}?</h2>
          <p>We’ll tell {seller} that you agree. You don’t pay anything now.</p>
          {problem && <p role="alert">{problem}</p>}
          <button type="button" className="main" disabled={busy} onClick={accept}>
            Yes, I agree
          </button>
          <button type="button" className="quiet" onClick={() => setStep(undefined)}>
            Not yet
          </button>
        </ClientSheet>
      )}
      {step === "done" && (
        <ClientSheet title="You said yes" onClose={() => setStep(undefined)}>
          <Mark />
          <h2>You said yes</h2>
          <p>We’re letting {seller} know. They’ll send you the invoice next, on a link like this one.</p>
          <button type="button" className="main" onClick={() => setStep(undefined)}>
            Done
          </button>
        </ClientSheet>
      )}
    </>
  );
}
