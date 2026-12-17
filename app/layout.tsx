import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = { title: "Majemu", description: "Invoices, installments, and receipts in one link." };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-NG">
      <body>
        <header><nav aria-label="Main navigation"><Link href="/">Majemu</Link><Link href="/pilot">Pilot workspace</Link></nav></header>
        {children}
      </body>
    </html>
  );
}
