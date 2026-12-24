import type { ReactNode } from "react";
import "./public.css";
import "./pages.css";
import PublicLayoutProvider from "@/components/public-layout-provider";

export default function PublicLayout({ children }: { children: ReactNode }) {
  return <PublicLayoutProvider>{children}</PublicLayoutProvider>;
}
