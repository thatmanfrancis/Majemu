import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { CookieNotice } from "@/components/cookie-notice";
import { dashFontClass } from "@/lib/dash/fonts";
import "../dash.css";

export const metadata: Metadata = { title: { default: "Majemu", template: "%s | Majemu" }, robots: { index: false, follow: false } };

// Lets the page reach the edges of an iPhone screen. dash.css then keeps things clear of the edges with env(safe-area-inset-*).
export const viewport: Viewport = { viewportFit: "cover" };

export default function DashLayout({ children }: { children: ReactNode }) {
  return (
    <div className={`dash ${dashFontClass}`}>
      {children}
      <CookieNotice />
    </div>
  );
}
