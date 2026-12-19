import type { Metadata } from "next";
import Image from "next/image";

export const metadata: Metadata = { title: "Company | Majemu" };

export default function CompanyPage() {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="rounded-2xl border border-neutral-200 bg-white p-7 sm:p-12">
        <h1 className="m-0 text-sm font-semibold text-neutral-600">Company</h1>
        <p className="mt-5 mb-0 max-w-[16ch] text-4xl font-semibold tracking-tight sm:text-6xl">Built in Nigeria.</p>
        <p className="mt-6 mb-0 max-w-md text-lg text-neutral-700">
          We’re building Majemu for freelancers and businesses that need a clearer way to agree on payment, share invoices, and keep records of what came in.
        </p>
      </div>
      <div className="grid min-h-48 place-items-center rounded-2xl bg-black p-10">
        <Image src="/majemu_white.png" alt="Majemu" width={320} height={101} className="h-auto w-full max-w-64" />
      </div>
    </div>
  );
}
