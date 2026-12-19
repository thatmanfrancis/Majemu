import type { ReactNode } from "react";
import PublicLayoutProvider from "@/components/public-layout-provider";

export default function PublicLayout({ children }: { children: ReactNode }) {
  return <PublicLayoutProvider>{children}</PublicLayoutProvider>;
}
