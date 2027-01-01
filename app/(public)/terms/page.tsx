import Link from "next/link";
import { Contact, LegalName, PolicyPage, type Chapter } from "@/components/policy-page";
import { company } from "@/lib/company";
import { trialDays } from "@/lib/plans";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  path: "/terms",
  title: "Terms and conditions | Majemu",
  description: "What you can expect from Majemu, and what we expect from you.",
  picture: "home",
});

const chapters: Chapter[] = [
  {
    id: "agree",
    title: "The agreement",
    body: (
      <p>
        These terms are an agreement between you and <LegalName otherwise="Majemu (“we”)">{(name) => `${name}, which runs Majemu (“we”)`}</LegalName>, based in{" "}
        {company.location}. By using Majemu, you accept them. If you use Majemu for a business, you confirm that you’re allowed to accept them for that business. You must be at least 18.
      </p>
    ),
  },
  {
    id: "what",
    title: "Our service",
    body: (
      <>
        <p>Majemu helps you create quotes and invoices, split them into parts, share them by link, record payments and give receipts.</p>
        <p>
          <b>We don’t hold, move or process money.</b> Your clients pay your bank account directly. Majemu isn’t a bank, a wallet or a payment processor, and it
          doesn’t give tax, legal or accounting advice.
        </p>
      </>
    ),
  },
  {
    id: "account",
    title: "Your account",
    body: (
      <ul>
        <li>Give us correct details and keep them up to date.</li>
        <li>Keep your password private, and tell us quickly if someone else gets in.</li>
        <li>You’re responsible for the people you add to your workspace and what they do there.</li>
      </ul>
    ),
  },
  {
    id: "invoices",
    title: "Your invoices",
    body: (
      <ul>
        <li>You’re responsible for what your invoices say, including prices, VAT, due dates and bank details. Check them before you send.</li>
        <li>Once you send an invoice, it’s locked. You can still edit its short message, and earlier versions stay visible.</li>
        <li>Anyone with an invoice link can open it, so share it only with the person it’s for.</li>
        <li>Add and contact people only for real business.</li>
      </ul>
    ),
  },
  {
    id: "payments",
    title: "Payments",
    body: (
      <>
        <p>
          When a client says they’ve paid, that’s only a report. The balance changes when you confirm the payment, or when your connected bank shows a transfer
          with the right reference and amount.
        </p>
        <p>Automatic matching can be late or miss a payment, so check your bank account before you hand over work or goods.</p>
        <p>The deal is between you and your client. If you disagree about the work or the money, it’s for the two of you to settle.</p>
      </>
    ),
  },
  {
    id: "rules",
    title: "What’s not allowed",
    body: (
      <>
        <p>Don’t use Majemu to:</p>
        <ul>
          <li>send fake invoices or pretend to be someone else</li>
          <li>collect money for anything illegal</li>
          <li>harass people or send spam</li>
          <li>break into, overload or copy the service</li>
        </ul>
        <p>If you do, we can pause or close your account. We’ll tell you why first, unless it’s urgent or the law stops us.</p>
      </>
    ),
  },
  {
    id: "cost",
    title: "Prices and trials",
    body: (
      <p>
        Joining the waitlist is free. When paid plans start, each business gets one free trial of {trialDays} days. You’ll see the price before you pay, and we
        won’t charge you without your say. If you don’t continue, you can still open and save what you’ve sent. Refunds follow our{" "}
        <Link href="/refunds">refund policy</Link>.
      </p>
    ),
  },
  {
    id: "community",
    title: "Community and ideas",
    body: (
      <p>
        Community coins aren’t money, and the totals are a guide for us, not a promise to build something. If you suggest an idea, we may reword it, publish it
        and build it without paying you. Don’t include private details about yourself or anyone else.
      </p>
    ),
  },
  {
    id: "yours",
    title: "Ownership",
    body: (
      <p>
        Your invoices, logo and records belong to you. You allow us to store and show them so that Majemu can work. The Majemu name and logo belong to us, and
        you can’t use them as your own.
      </p>
    ),
  },
  {
    id: "changes",
    title: "Changes and leaving",
    body: (
      <>
        <p>Majemu will change over time. If we remove something you rely on, or change these terms in a way that matters, we’ll email you first.</p>
        <p>You can stop using Majemu at any time and ask us to close your account. Save copies of the records you need first.</p>
      </>
    ),
  },
  {
    id: "wrong",
    title: "Our responsibility",
    body: (
      <p>
        We work to keep Majemu available and correct, but we can’t promise it will never be down or make a mistake. As far as the law allows, we’re not
        responsible for money sent to a wrong account, for a client who doesn’t pay, or for business you lose because of it. Nothing here takes away your rights
        under Nigerian law, including the Federal Competition and Consumer Protection Act 2018.
      </p>
    ),
  },
  {
    id: "law",
    title: "Law and disputes",
    body: (
      <p>
        The laws of Nigeria apply to these terms. If there’s a problem, please talk to us first. If we can’t settle it together, Nigerian courts can decide.
      </p>
    ),
  },
  { id: "contact", title: "Contact", body: <Contact /> },
];

export default function Page() {
  return (
    <PolicyPage
      title="Terms and conditions"
      summary="You run your business and your invoices. We keep the record, and we never hold your money."
      object="links"
      objectAlt="Two chain links joined together"
      chapters={chapters}
    />
  );
}
