import { WaitlistForm } from "@/components/waitlist-form";

export default function Home() {
  return (
    <div className="grid items-start gap-12 lg:grid-cols-[1fr_minmax(0,25rem)] lg:gap-16">
      <div className="min-w-0">
        <section className="m-0 scroll-mt-8">
          <h1 className="m-0 max-w-[15ch] text-4xl leading-tight font-semibold tracking-tight sm:text-6xl">
            One link for every invoice.
          </h1>
          <p className="mt-5 mb-0 max-w-md text-lg text-neutral-700">
            Share an invoice, agree on installments, and keep track of what’s paid and what’s due.
          </p>
        </section>

      </div>

      <section id="join-waitlist" className="m-0 scroll-mt-8 rounded-xl border border-neutral-200 bg-white p-5 sm:p-7">
        <h2 className="mt-0 mb-5 text-2xl font-semibold tracking-tight">Join the waitlist</h2>
        <WaitlistForm />
      </section>
    </div>
  );
}
