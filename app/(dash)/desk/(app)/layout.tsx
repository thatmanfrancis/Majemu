import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { Shell } from "@/components/dash/shell";
import { openBusiness, sidebarCookie } from "@/lib/dash/session";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const { user, business, businesses } = await openBusiness();
  const folded = (await cookies()).get(sidebarCookie)?.value === "folded";
  return (
    // A new key per business, so nothing from the last one stays on the screen.
    <Shell
      key={business.id}
      user={user}
      businesses={businesses}
      business={business}
      addsExpenses={business.addsExpenses}
      folded={folded}
      cookieName={sidebarCookie}
    >
      {children}
    </Shell>
  );
}
