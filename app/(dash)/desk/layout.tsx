import type { Metadata } from "next";
import type { ReactNode } from "react";
import { fontClass } from "@/lib/fonts";
import "../dash.css";

export const metadata: Metadata = { title: { default: "Majemu", template: "%s | Majemu" }, robots: { index: false, follow: false } };

export default function DashLayout({ children }: { children: ReactNode }) {
  return <div className={`dash ${fontClass}`}>{children}</div>;
}
