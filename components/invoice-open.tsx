"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Tells the business that its client opened the link, and gets the latest payments when the client comes back from their bank app. */
export function InvoiceOpen({ token }: { token: string }) {
  const router = useRouter();
  useEffect(() => {
    let seen = false;
    function look() {
      if (document.visibilityState !== "visible") return;
      void fetch(`/api/public/invoices/${token}/open`, { method: "POST", keepalive: true }).catch(() => undefined);
      if (seen) router.refresh();
      seen = true;
    }
    look();
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [router, token]);
  return null;
}
