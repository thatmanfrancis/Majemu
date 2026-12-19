import type { Metadata } from "next";

export const metadata: Metadata = { title: "Why Majemu" };

const steps = [
  { title: "Share a single link", description: "Send your client an invoice they can open, review, and save as a PDF." },
  { title: "Set your own installments", description: "Choose how much is due at each milestone. Clients can also clear the full balance." },
  { title: "Keep a payment record", description: "Record confirmed transfers and let your client see what they paid and what remains." },
];

export default function WhyMajemuPage() {
  return (
    <div className="grid gap-8 lg:grid-cols-[1.35fr_1fr] lg:gap-12">
      <div className="rounded-2xl bg-black p-7 text-white sm:p-12">
        <h1 className="m-0 text-sm font-semibold text-neutral-300">Why Majemu</h1>
        <p className="mt-6 mb-0 max-w-[16ch] text-4xl font-semibold tracking-tight sm:text-6xl">Invoice the way you work.</p>
        <ol className="mt-10 mb-0 divide-y divide-neutral-700 pl-5">
          {steps.map(({ title, description }) => (
            <li key={title} className="py-4 pl-2">
              <h2 className="m-0 text-lg font-semibold">{title}</h2>
              <p className="mt-1 mb-0 text-neutral-300">{description}</p>
            </li>
          ))}
        </ol>
      </div>

      <div className="self-center rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8">
        <p className="m-0 text-sm font-medium text-neutral-600">Example invoice</p>
        <h2 className="mt-2 mb-0 text-2xl font-semibold">Website redesign</h2>
        <p className="mt-2 mb-6 text-neutral-600">₦150,000 total</p>
        <div className="space-y-3">
          <div className="flex flex-wrap justify-between gap-2 rounded-lg bg-neutral-100 p-4">
            <span>Deposit · Paid</span><strong>₦45,000</strong>
          </div>
          <div className="flex flex-wrap justify-between gap-2 rounded-lg border border-neutral-200 p-4">
            <span>Delivery · Remaining</span><strong>₦105,000</strong>
          </div>
        </div>
      </div>
    </div>
  );
}
