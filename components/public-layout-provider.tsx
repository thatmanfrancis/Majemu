import type { ReactNode } from "react";
import Header from "@/components/header";

export default function PublicLayoutProvider({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-neutral-100 text-black">
      <Header />
      <main className="mx-auto box-border max-w-6xl px-4 pt-12 pb-20 sm:px-8 sm:pt-20">
        {children}
      </main>
    </div>
  );
}
