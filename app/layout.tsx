import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { ServiceWorker } from "@/components/service-worker";
import { siteDescription, siteUrl } from "@/lib/site";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "Majemu",
  description: siteDescription,
  applicationName: "Majemu",
  appleWebApp: { title: "Majemu", statusBarStyle: "black" },
  formatDetection: { telephone: false },
  verification: { google: process.env.GOOGLE_SITE_VERIFICATION, other: process.env.BING_SITE_VERIFICATION ? { "msvalidate.01": process.env.BING_SITE_VERIFICATION } : undefined },
};

export const viewport: Viewport = { themeColor: "#050505" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-NG">
      {/* Browser extensions such as ColorZilla add attributes to body before React loads, which is not a fault here. */}
      <body suppressHydrationWarning>
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
