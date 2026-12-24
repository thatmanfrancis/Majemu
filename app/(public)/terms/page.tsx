import Link from "next/link";
import { Contact, PolicyPage, type Chapter } from "@/components/policy-page";
import { company } from "@/lib/company";
import { trialDays } from "@/lib/plans";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  path: "/terms",
  title: "Terms of use | Majemu",
  description: "What you can expect from Majemu, and what we expect from you.",
  picture: "home",
});

const chapters: Chapter[] = [
  {
    id: "agree",
    title: "The agreement",
    body: (
      <>
        <p>
          These terms are between you and {company.legalName ?? "the team behind getmajemu.com"}. By using Majemu, you accept them. If you use it for a
          business, you’re also accepting for that business, so make sure you’re allowed to.
        </p>
        <p>You need to be at least 18.</p>
      </>
    ),
  },
  {
    id: "what",
    title: "What Majemu does",
    body: (
      <>
        <p>Majemu helps you make quotes and invoices, split them into parts, share them by link, record payments and give receipts.</p>
        <p>
          <b>We don’t hold, move or process money.</b> Your clients pay your bank account directly. We’re not a bank, a wallet or a payment processor,
          and Majemu isn’t tax, legal or accounting advice.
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
        <li>Keep your password to yourself, and tell us quickly if someone else gets in.</li>
        <li>You’re responsible for the people you add to your workspace and what they do there.</li>
      </ul>
    ),
  },
  {
    id: "invoices",
    title: "Your invoices",
    body: (
      <ul>
        <li>You’re responsible for what your invoices say, including prices, VAT, due dates and bank details. Check the account number before you send.</li>
        <li>Once an invoice is sent, it’s locked. You can still edit its short message, and the earlier versions stay visible.</li>
        <li>Anyone with an invoice link can open it. Share it only with the person it’s for.</li>
        <li>Only add someone’s details if you have a good reason to, and only contact them about real business.</li>
      </ul>
    ),
  },
  {
    id: "payments",
    title: "Payments and bank matching",
    body: (
      <>
        <p>
          When a client says they’ve paid, that’s only a report. The balance changes when you confirm the payment, or when a connected bank account shows a
          transfer with the right reference and amount.
        </p>
        <p>
          Matching depends on your bank, on Mono and on the reference your client types. It can be late, or miss a payment. Check your own bank account
          before you hand over work or goods.
        </p>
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
          <li>send fake invoices, or pretend to be someone else</li>
          <li>collect money for anything illegal</li>
          <li>harass people or send spam</li>
          <li>break into, overload or copy the service</li>
        </ul>
        <p>If you do, we can pause or close your account. Unless it’s urgent or the law stops us, we’ll tell you why first.</p>
      </>
    ),
  },
  {
    id: "community",
    title: "The community page",
    body: (
      <>
        <p>
          What you post there is public, along with the name you give. It stays yours, and you let us show it on the page. You get one comment, and you can
          reply to other people as often as you need to.
        </p>
        <p>
          Be decent. Don’t post links, phone numbers, account numbers or other people’s private details. We hide or remove posts that break these
          rules, and a post that several people report is hidden until we’ve read it.
        </p>
      </>
    ),
  },
  {
    id: "cost",
    title: "What it costs",
    body: (
      <p>
        Joining the waitlist is free. When paid plans start, each one begins with a free trial of {trialDays} days, one for each business. You’ll see
        the price before you pay, and nothing will be charged without your say. If you don’t carry on after the trial, you can still open and save what
        you’ve sent. Refunds follow our <Link href="/refunds">refund policy</Link>.
      </p>
    ),
  },
  {
    id: "yours",
    title: "What belongs to whom",
    body: (
      <p>
        Your invoices, logo and records are yours. You let us store and show them so that Majemu can work. The Majemu name and logo are ours, so please
        don’t use them as your own.
      </p>
    ),
  },
  {
    id: "changes",
    title: "Changes and leaving",
    body: (
      <>
        <p>Majemu is new and will change. If we remove something you rely on, or change these terms in a way that matters, we’ll email you before it happens.</p>
        <p>You can stop using Majemu at any time. Ask us to close your account and we’ll do it. Save copies of the records you need first.</p>
      </>
    ),
  },
  {
    id: "wrong",
    title: "If something goes wrong",
    body: (
      <>
        <p>
          We work to keep Majemu running and correct, but we can’t promise it will never be down or make a mistake. As far as the law allows, we’re not
          responsible for money sent to a wrong account, for a client who doesn’t pay, or for business you lose because of it.
        </p>
        <p>
          Nothing here takes away rights you have under Nigerian law, including the Federal Competition and Consumer Protection Act 2018. These terms
          follow the laws of Nigeria. Talk to us first if there’s a problem. If we can’t fix it together, Nigerian courts can decide.
        </p>
      </>
    ),
  },
  { id: "contact", title: "Contact", body: <Contact /> },
];

export default function Page() {
  return (
    <PolicyPage
      title="Terms of use"
      summary="You run your business and your invoices. We keep the record, and we never hold your money."
      object="links"
      objectAlt="Two chain links joined together"
      chapters={chapters}
    />
  );
}
