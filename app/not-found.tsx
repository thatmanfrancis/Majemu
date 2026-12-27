import type { Metadata } from "next";
import Link from "next/link";
import { NotFoundStyles } from "@/components/not-found-styles";
import PublicLayoutProvider from "@/components/public-layout-provider";

export const metadata: Metadata = { title: "Page not found | Majemu" };

// This is the page for the whole app. Don't replace it with a [...catch-all] route: those send visitors a list of the routes beside them, /desk included.
export default function NotFound() {
  return (
    <PublicLayoutProvider>
      <NotFoundStyles />
      <section className="lost" data-tone="dark">
        <h1>There’s nothing here.</h1>
        <p>The address may be wrong, or the page may have moved.</p>
        <Link href="/" className="btn">
          Go to the home page
        </Link>
      </section>
    </PublicLayoutProvider>
  );
}
