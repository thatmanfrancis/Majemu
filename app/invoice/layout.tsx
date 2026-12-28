import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { dashFontClass } from "@/lib/dash/fonts";
import "./invoice.css";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };
export const viewport: Viewport = { themeColor: "#f3f3f3", viewportFit: "cover" };

/** What clients open from a link. They have no account, so nothing here leads into the app. */
export default function ClientLayout({ children }: { children: ReactNode }) {
  return <div className={`guest ${dashFontClass}`}>{children}</div>;
}
