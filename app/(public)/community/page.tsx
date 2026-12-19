import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Community | Majemu" };

export default function CommunityPage() {
  return (
    <div className="rounded-2xl border border-neutral-200 bg-white p-7 sm:p-12 lg:p-16">
      <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr] lg:items-end lg:gap-16">
        <div>
          <h1 className="m-0 text-sm font-semibold text-neutral-600">Community</h1>
          <p className="mt-5 mb-0 max-w-[16ch] text-4xl font-semibold tracking-tight sm:text-6xl">Help shape Majemu.</p>
        </div>
        <div className="border-t border-neutral-200 pt-6 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
          <p className="m-0 max-w-prose text-lg text-neutral-700">
            If you invoice clients as a freelancer, agency, or small business, tell us how you work today and what you’d like to improve.
          </p>
          <Link href="/#join-waitlist" className="mt-6 inline-block rounded-md bg-black px-4 py-2.5 text-sm font-semibold text-white no-underline hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black">
            Join waitlist
          </Link>
        </div>
      </div>
    </div>
  );
}
