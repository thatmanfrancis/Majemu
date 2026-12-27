"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { choicesCookie, choicesMaxAge, hasAnswered, optionalCookies, savedAnswers, writeAnswers } from "@/lib/cookie-choices";

const openEvent = "majemu:cookies";
const optional = new Intl.ListFormat("en", { type: "conjunction" }).format(optionalCookies.map(({ ask }) => ask));

/** A small card that asks about cookies and stays until it's answered. The page behind it can still be scrolled and used. */
export function CookieNotice() {
  const card = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<string>();

  useEffect(() => {
    // Only the browser knows the answer, because the public pages are built ahead of time.
    setOpen(!hasAnswered(savedAnswers()));
    const reopen = () => {
      setSaved(savedAnswers());
      setOpen(true);
      requestAnimationFrame(() => card.current?.focus());
    };
    addEventListener(openEvent, reopen);
    return () => removeEventListener(openEvent, reopen);
  }, []);

  if (!open) return null;

  const answer = (yes: boolean) => {
    const secure = location.protocol === "https:" ? "; secure" : "";
    document.cookie = `${choicesCookie}=${writeAnswers(yes)}; path=/; max-age=${choicesMaxAge}; samesite=lax${secure}`;
    setOpen(false);
  };

  return (
    <section ref={card} className="cookie-notice" aria-label="Cookies" tabIndex={-1}>
      <Image src="/objects/lock.webp" alt="" width={48} height={48} />
      <p>
        Majemu needs a few cookies to work. Can we also {optional}?{" "}
        {hasAnswered(saved) && `Last time you said ${saved === writeAnswers(true) ? "yes" : "no"}. `}
        <Link href="/privacy#cookies">Read more</Link>
      </p>
      <div>
        <button type="button" onClick={() => answer(false)}>
          Decline
        </button>
        <button type="button" onClick={() => answer(true)}>
          Accept
        </button>
      </div>
    </section>
  );
}

/** Opens the notice again, so that a yes is as easy to take back as it was to give. */
export function CookieChoicesButton({ className }: { className?: string }) {
  return (
    <button type="button" className={className} onClick={() => dispatchEvent(new Event(openEvent))}>
      Cookie choices
    </button>
  );
}
