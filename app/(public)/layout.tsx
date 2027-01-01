import type { ReactNode } from "react";
import "./public.css";
import "./pages.css";
import PublicLayoutProvider from "@/components/public-layout-provider";

// An admin can change the contact address on these pages. Saving it updates them at once, and this covers a build that had no database.
export const revalidate = 300;

export default function PublicLayout({ children }: { children: ReactNode }) {
  return <PublicLayoutProvider>{children}</PublicLayoutProvider>;
}
