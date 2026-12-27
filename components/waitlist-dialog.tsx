"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useModal } from "@/components/modal";
import { WaitlistForm } from "@/components/waitlist-form";

const WaitlistContext = createContext<(about?: string) => void>(() => undefined);

/** Opens the waitlist form, with an answer to "What would you use Majemu for?" if there is one. */
export const useWaitlist = () => useContext(WaitlistContext);

type ButtonProps = {
  children: ReactNode;
  className?: string;
  /** Fills in "What would you use Majemu for?", so that one tap can carry an answer. */
  about?: string;
  onOpen?: () => void;
};

export function WaitlistButton({ children, className = "btn", about, onOpen }: ButtonProps) {
  const open = useWaitlist();
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        onOpen?.();
        open(about);
      }}
    >
      {children}
    </button>
  );
}

export function WaitlistProvider({ children }: { children: ReactNode }) {
  // A new key gives every visit to the dialog a fresh form.
  const [visit, setVisit] = useState(0);
  const [about, setAbout] = useState<string>();
  const { open: show, close, dialog } = useModal(() => setVisit(0));

  const open = useCallback(
    (about?: string) => {
      if (!show()) return;
      setAbout(about);
      setVisit((count) => count + 1);
    },
    [show],
  );

  // A link to /#waitlist opens the form, so it can be shared.
  useEffect(() => {
    const openFromLink = () => {
      if (location.hash === "#waitlist") open();
    };
    openFromLink();
    addEventListener("hashchange", openFromLink);
    return () => removeEventListener("hashchange", openFromLink);
  }, [open]);

  return (
    <WaitlistContext.Provider value={open}>
      {children}
      <dialog {...dialog} aria-label="Join the waitlist">
        {visit > 0 && <WaitlistForm key={visit} about={about} onClose={close} />}
      </dialog>
    </WaitlistContext.Provider>
  );
}
