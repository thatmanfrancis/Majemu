import Link from "next/link";
import { WaitlistForm } from "@/components/waitlist-form";

export default function Home() {
  return <main>
    <h1>Invoicing with Majemu</h1>
    <p>Send one link for your invoice, installments, and receipts.</p>
    <p><Link href="/login">Sign in to the pilot</Link></p>
    <section aria-labelledby="join-waitlist">
      <h2 id="join-waitlist">Join the waitlist</h2>
      <p>We’ll use these details to plan the launch and contact you about early access.</p>
      <WaitlistForm />
    </section>
  </main>;
}
