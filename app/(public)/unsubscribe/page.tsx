import type { Metadata } from "next";
import { Contact } from "@/components/policy-page";
import { Unsubscribe } from "@/components/unsubscribe";
import { isUnsubscribeLink } from "@/lib/unsubscribe";

export const metadata: Metadata = { title: "Unsubscribe | Majemu", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function UnsubscribePage({ searchParams }: PageProps<"/unsubscribe">) {
  const { t } = await searchParams;
  const token = typeof t === "string" ? t : "";
  return (
    <section className="policy-top stop" data-tone="light">
      {(await isUnsubscribeLink(token)) ? (
        <Unsubscribe token={token} />
      ) : (
        <div>
          <h1>This link doesn’t work.</h1>
          <p>Use the Unsubscribe link at the bottom of one of our emails, or ask us to do it for you.</p>
          <Contact />
        </div>
      )}
    </section>
  );
}
