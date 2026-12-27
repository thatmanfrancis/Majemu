import type { Metadata } from "next";
import type { ReactNode } from "react";
import { CookieNotice } from "@/components/cookie-notice";
import { fontClass } from "@/lib/fonts";
import "./desk.css";

// The way into the app. proxy.ts keeps it out of sight until the app opens.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function DeskLayout({ children }: { children: ReactNode }) {
  return (
    <div className={`desk ${fontClass}`}>
      {children}
      <CookieNotice />
    </div>
  );
}
