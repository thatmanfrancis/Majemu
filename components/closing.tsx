import type { ReactNode } from "react";
import { WaitlistButton } from "@/components/waitlist-dialog";

/** A heading that slides up from behind its own baseline when it scrolls into view. */
export function RisingHeading({ children }: { children: ReactNode }) {
  return (
    <h2 className="in">
      <span className="rise">
        <span>{children}</span>
      </span>
    </h2>
  );
}

/** `slim` is the shorter version for every page but the landing page. */
export function Closing({ children, slim }: { children: ReactNode; slim?: boolean }) {
  return (
    <section className={slim ? "close slim" : "close card-in"} data-tone="dark">
      <RisingHeading>{children}</RisingHeading>
      <WaitlistButton>Join the waitlist</WaitlistButton>
    </section>
  );
}
