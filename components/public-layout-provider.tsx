import type { ReactNode } from "react";
import { CookieNotice } from "@/components/cookie-notice";
import Footer from "@/components/footer";
import Header from "@/components/header";
import { SiteMotion } from "@/components/site-motion";
import { WaitlistProvider } from "@/components/waitlist-dialog";
import { fontClass } from "@/lib/fonts";

export default function PublicLayoutProvider({ children }: { children: ReactNode }) {
  return (
    <div className={`site ${fontClass}`}>
      <WaitlistProvider>
        <Header />
        <main>{children}</main>
        <Footer />
      </WaitlistProvider>
      <CookieNotice />
      <SiteMotion />
    </div>
  );
}
