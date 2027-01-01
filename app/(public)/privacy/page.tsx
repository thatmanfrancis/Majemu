import { CookieChoicesButton } from "@/components/cookie-notice";
import { Contact, LegalName, PolicyPage, type Chapter } from "@/components/policy-page";
import { company } from "@/lib/company";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  path: "/privacy",
  title: "Privacy policy | Majemu",
  description: "What Majemu collects, why, who else sees it, and how to have it corrected or removed.",
  picture: "home",
});

const chapters: Chapter[] = [
  {
    id: "who",
    title: "About this policy",
    body: (
      <>
        <p>
          <LegalName>{(name) => `Majemu is run by ${name}. `}</LegalName>Majemu (“we”) is based in {company.location}. This policy explains how we handle personal
          information on our website, in Majemu accounts and on the invoice links that businesses share.
        </p>
        <p>
          <b>If a business sent you an invoice,</b> that business decides what goes on it, and we store and show it on their behalf. If something on it is
          wrong, please ask them first. You can also contact us, and we’ll help.
        </p>
      </>
    ),
  },
  {
    id: "collect",
    title: "Information we collect",
    body: (
      <ul>
        <li>
          <b>Waitlist:</b> your name, email address, country, type of business and what you’d use Majemu for.
        </li>
        <li>
          <b>Your account:</b> your name, email address and password. If you sign in with Google or Apple, they share your name, email address and sometimes
          your photo.
        </li>
        <li>
          <b>Your business:</b> its name, address, tax number, logo and bank account, and the people you add to your team.
        </li>
        <li>
          <b>Your records:</b> the clients, quotes, invoices, payments, expenses and receipts you keep in Majemu.
        </li>
        <li>
          <b>Your bank, if you connect it:</b> your account details and incoming transfers, through Mono. We use them only to find payments your clients have
          reported, and keep only the ones that match. We never see your bank password and can’t move your money.
        </li>
        <li>
          <b>Invoice links:</b> when an invoice is first opened, and whether the client says they’ve paid.
        </li>
        <li>
          <b>Community page:</b> where you put your coins and the ideas you suggest. Other visitors see the totals, never who chose what. We may publish an idea
          without your name.
        </li>
        <li>
          <b>Job applications:</b> what you send us when you apply.
        </li>
        <li>
          <b>Security:</b> limited technical information, such as your network address, to prevent spam and misuse.
        </li>
      </ul>
    ),
  },
  {
    id: "why",
    title: "How we use it",
    body: (
      <>
        <p>We use personal information only when the law gives us a reason to:</p>
        <ul>
          <li>
            <b>To provide our service:</b> running your account, invoices, reminders and receipts.
          </li>
          <li>
            <b>With your consent:</b> managing the waitlist, emailing you about it and about news from Majemu, and checking your connected bank for payments. You can withdraw it at any time.
          </li>
          <li>
            <b>For our legitimate interests:</b> keeping Majemu secure, fixing problems, reading your ideas, considering job applications, and emailing
            account holders about what’s new in Majemu.
          </li>
          <li>
            <b>To meet legal duties:</b> keeping the records the law requires.
          </li>
        </ul>
        <p>Every email with news about Majemu has a link to unsubscribe. We still send the ones you need, such as invoices, receipts and sign-in codes.</p>
      </>
    ),
  },
  {
    id: "share",
    title: "Who we share it with",
    body: (
      <>
        <p>We don’t sell personal information or show ads. We share it only with:</p>
        <ul>
          <li>
            <b>The people you work with:</b> clients you send an invoice to, and team members with the access you give them. Anyone who has an invoice link can
            open it.
          </li>
          <li>
            <b>Companies that help us run Majemu:</b> our hosting providers, Resend for email, Mono for bank connections, and Google or Apple if you sign in
            with them.
          </li>
          <li>
            <b>The authorities:</b> when Nigerian law requires it.
          </li>
        </ul>
        <p>Some of these companies store information outside Nigeria. When they do, we follow the transfer rules in the Nigeria Data Protection Act.</p>
      </>
    ),
  },
  {
    id: "cookies",
    title: "Cookies",
    body: (
      <>
        <p>Cookies are small files that a website keeps on your device. We don’t use them for advertising or to follow you to other websites.</p>
        <ul>
          <li>
            <b>Essential cookies</b> keep you signed in and secure, and remember your cookie choice, the business you last opened and your community coins. They
            last for up to a year.
          </li>
          <li>
            <b>Optional cookies</b> remember how you like your dashboard set up. They last for up to a year, and we use them only if you accept.
          </li>
        </ul>
        <p>You can change your choice at any time. Google, Apple and Mono may use their own cookies when you use their services.</p>
        <CookieChoicesButton className="btn dark" />
      </>
    ),
  },
  {
    id: "keep",
    title: "How long we keep it",
    body: (
      <ul>
        <li>
          <b>Waitlist details:</b> until the waitlist ends or you ask us to remove them.
        </li>
        <li>
          <b>Account and business records:</b> while your account is open, and for 30 days after it closes, so that a mistake can be undone. After that, only where
          the law requires it.
        </li>
        <li>
          <b>Sent invoices and receipts:</b> these are a record for both sides, so they can’t be edited, and they stay after an account closes. Contact us if one needs to come down.
        </li>
        <li>
          <b>Community coins and ideas:</b> until you take your coins back, or ask us to remove your idea.
        </li>
        <li>
          <b>Unsubscribes:</b> if you unsubscribe, we keep your email address on a list so that we don’t send you news again.
        </li>
        <li>
          <b>Job applications:</b> for as long as we need them to fill the role.
        </li>
      </ul>
    ),
  },
  {
    id: "safe",
    title: "How we protect it",
    body: (
      <p>
        We protect passwords so that nobody, including us, can read them. We also limit who can see your records and block repeated sign-in attempts. No service
        is perfectly secure. If a breach puts you at risk, we’ll report it to the Nigeria Data Protection Commission within 72 hours of finding out, and tell
        you without delay when the risk is high.
      </p>
    ),
  },
  {
    id: "rights",
    title: "Your rights",
    body: (
      <>
        <p>Under the Nigeria Data Protection Act 2023, you can ask us to:</p>
        <ul>
          <li>show you the information we hold about you, or give you a copy</li>
          <li>correct or delete it</li>
          <li>limit how we use it, or stop using it where you object</li>
          <li>act on a consent you’ve withdrawn</li>
        </ul>
        <p>
          It’s free, and we’ll reply within 30 days. We may need to confirm who you are first. If you’re not happy with our answer, you can complain to the{" "}
          <a href="https://ndpc.gov.ng">Nigeria Data Protection Commission</a>.
        </p>
      </>
    ),
  },
  {
    id: "children",
    title: "Children",
    body: <p>Majemu is for people aged 18 and over. If you believe a child has given us their details, tell us and we’ll delete them.</p>,
  },
  {
    id: "changes",
    title: "Changes and contact",
    body: (
      <>
        <p>We’ll update the date at the top when this policy changes. If a change affects you in a real way, we’ll email you first.</p>
        <Contact />
      </>
    ),
  },
];

export default function Page() {
  return (
    <PolicyPage
      title="Privacy policy"
      summary="We collect only what Majemu needs to work, and we never sell it. You can ask us to show, correct or delete yours."
      object="lock"
      objectAlt="A black padlock with the Majemu mark"
      chapters={chapters}
    />
  );
}
