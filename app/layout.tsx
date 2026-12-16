import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "Invoice" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en-NG"><body>{children}</body></html>;
}
