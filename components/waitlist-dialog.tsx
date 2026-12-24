"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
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
  const dialog = useRef<HTMLDialogElement>(null);
  const pressedBackdrop = useRef(false);
  // A new key gives every visit to the dialog a fresh form.
  const [visit, setVisit] = useState(0);
  const [about, setAbout] = useState<string>();

  const open = useCallback((about?: string) => {
    if (!dialog.current || dialog.current.open) return;
    setAbout(about);
    setVisit((count) => count + 1);
    document.documentElement.style.overflow = "hidden";
    dialog.current.showModal();
  }, []);

  const close = useCallback(() => {
    const element = dialog.current;
    if (!element) return;
    if (matchMedia("(prefers-reduced-motion:reduce)").matches) return element.close();
    element.classList.add("out");
    setTimeout(() => {
      element.classList.remove("out");
      element.close();
    }, 190);
  }, []);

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
      <dialog
        ref={dialog}
        aria-label="Join the waitlist"
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
        onClose={() => {
          document.documentElement.style.overflow = "";
          setVisit(0);
        }}
        onPointerDown={(event) => {
          pressedBackdrop.current = event.target === event.currentTarget;
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget && pressedBackdrop.current) close();
        }}
      >
        {visit > 0 && <WaitlistForm key={visit} about={about} onClose={close} />}
      </dialog>
    </WaitlistContext.Provider>
  );
}
