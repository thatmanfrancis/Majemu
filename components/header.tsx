"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { navigation } from "@/components/navigation";
import { WaitlistButton } from "@/components/waitlist-dialog";

// lib/site-motion.ts sets data-tone and data-solid on the header as sections pass under it.
export default function Header() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.documentElement.style.overflow = "hidden";
    addEventListener("keydown", onKey);
    return () => {
      document.documentElement.style.overflow = "";
      removeEventListener("keydown", onKey);
    };
  }, [open]);

  const close = () => setOpen(false);
  return (
    <header className={open ? "open" : undefined}>
      <Link href="/" className="logo" aria-label="Majemu home" onClick={close}>
        <Image src="/majemu_white.png" alt="" width={116} height={37} priority className="on-dark" />
        <Image src="/majemu_black.png" alt="" width={116} height={37} priority className="on-light" />
      </Link>
      <nav id="site-nav" aria-label="Main">
        {navigation.map(({ href, label }) => (
          <Link key={href} href={href} onClick={close} aria-current={pathname === href ? "page" : undefined}>
            {label}
          </Link>
        ))}
      </nav>
      <WaitlistButton className="btn small" onOpen={close}>
        Join waitlist
      </WaitlistButton>
      <button type="button" className="menu" aria-expanded={open} aria-controls="site-nav" aria-label="Menu" onClick={() => setOpen(!open)}>
        <i />
        <i />
      </button>
      <div className="progress" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
    </header>
  );
}
