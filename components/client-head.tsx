import Image from "next/image";
import type { ReactNode } from "react";
import { PrintButton } from "@/components/print-button";
import { initials } from "@/lib/dash/display";

/** Not a <header>, because globals.css leaves those out when printing. The business at the top of everything its clients open. */
export function ClientHead({ seller, logoUrl, children }: { seller: string; logoUrl: string | null; children: ReactNode }) {
  return (
    <div className="from">
      <div>
        {logoUrl ? (
          // The logo can be on any website, so it can't go through the image optimizer.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoUrl} alt="" referrerPolicy="no-referrer" />
        ) : (
          <span className="initials" aria-hidden="true">
            {initials(seller)}
          </span>
        )}
        <div className="who">
          <b title={seller}>{seller}</b>
          <small>{children}</small>
        </div>
        <PrintButton />
      </div>
    </div>
  );
}

export const SentWith = () => (
  <p className="sent-with">
    Sent with{" "}
    <a href="/">
      <Image src="/majemu_black.png" alt="Majemu" width={84} height={27} />
    </a>
  </p>
);
