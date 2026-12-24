"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { InstallButton } from "@/components/install";
import { navigation, policies } from "@/components/navigation";
import { company } from "@/lib/company";

export default function Footer() {
  // The landing page ends on the full-width logo. The other pages keep it small.
  const landing = usePathname() === "/";
  return (
    <footer data-tone="dark">
      <div className="foot">
        {landing ? <p>Invoices, installments and receipts. Built in Nigeria.</p> : <Image src="/majemu_white.png" alt="Majemu" width={116} height={37} />}
        <nav aria-label="Footer">
          {[...navigation, ...policies].map(({ href, label }) => (
            <Link key={href} href={href}>
              {label}
            </Link>
          ))}
          {company.email && <a href={`mailto:${company.email}`}>Contact</a>}
          <InstallButton>Install Majemu</InstallButton>
        </nav>
      </div>
      {landing && (
        <div className="mark">
          <Image src="/majemu_white.png" alt="Majemu" width={1470} height={465} sizes="90vw" />
        </div>
      )}
    </footer>
  );
}
