import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { AdminShell } from "@/components/admin/shell";
import { CookieNotice } from "@/components/cookie-notice";
import { countWaiting } from "@/lib/admin/data";
import { adminFontClass } from "@/lib/admin/fonts";
import { requireAdmin } from "@/lib/admin/session";
import "./admin.css";

export const metadata: Metadata = { title: { default: "Majemu admin", template: "%s | Majemu admin" }, robots: { index: false, follow: false } };

export const viewport: Viewport = { viewportFit: "cover", themeColor: "#ffffff" };

// Don't add a loading.tsx here. It would answer people who aren't allowed in before the check is done.
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const admin = await requireAdmin();
  return (
    <div className={`adm ${adminFontClass}`}>
      <AdminShell admin={admin} waiting={await countWaiting()}>
        {children}
      </AdminShell>
      <CookieNotice />
    </div>
  );
}
