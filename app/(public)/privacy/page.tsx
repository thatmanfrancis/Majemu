import { Contact, PolicyPage, type Chapter } from "@/components/policy-page";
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
    title: "Who this covers",
    body: (
      <>
        <p>
          Majemu is run by {company.legalName ?? "the team behind getmajemu.com"}. This policy covers our website, the waitlist, Majemu accounts and
          the invoice links that businesses share.
        </p>
        <p>
          <b>If a business sent you an invoice,</b> that business decides what goes on it and why. We store it and show it on their behalf. Ask them
          first if something on it is wrong. You can still contact us, and we’ll help.
        </p>
      </>
    ),
  },
  {
    id: "collect",
    title: "What we collect",
    body: (
      <>
        <h3>When you join the waitlist</h3>
        <p>Your name, email address, country, how you invoice, what you do if you pick “Other”, and what you’d use Majemu for.</p>
        <h3>When you post in the community</h3>
        <p>
          The name you type, what you write and what you like. Everyone can see your name and your words. To keep it to one comment each, we put a random
          number in a cookie on your device. We also keep a scrambled form of your network address for a day, to stop floods of spam. We don’t look at
          anything else on your device.
        </p>
        <h3>When you have an account</h3>
        <ul>
          <li>Your name, email address and password. If you sign in with Google or Apple, we get your name, email address and, where they share it, your photo.</li>
          <li>Your business name, address, tax number, logo and the bank account your clients should pay into.</li>
          <li>The people you add to your workspace and what each one can do.</li>
          <li>What you record in Majemu: clients and their contact details, notes, quotes, invoices, payments, expenses and expense receipts.</li>
        </ul>
        <h3>When you connect your bank</h3>
        <p>
          This is optional and runs through Mono, a Nigerian open banking company. Majemu gets your account name, account number and bank, and can read
          incoming transfers. We look for the one that matches a payment your client reported. We save the match as a payment and don’t keep the rest.
          We never see your bank password from Mono, and Majemu doesn’t move money.
        </p>
        <h3>When you open an invoice link</h3>
        <p>We record when the invoice was first opened, and the business can choose to be told. If you say you’ve sent a transfer, we record that too.</p>
      </>
    ),
  },
  {
    id: "why",
    title: "Why we use it",
    body: (
      <table>
        <thead>
          <tr>
            <th scope="col">What for</th>
            <th scope="col">Our legal reason</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Running the waitlist and telling you when we roll out</td>
            <td>You agreed when you joined</td>
          </tr>
          <tr>
            <td>Showing your comments and keeping spam out of the community</td>
            <td>Our legitimate interest in a fair, safe page</td>
          </tr>
          <tr>
            <td>Giving you an account, invoices, reminders and receipts</td>
            <td>We need it to provide what you signed up for</td>
          </tr>
          <tr>
            <td>Checking your bank for a matching transfer</td>
            <td>You agreed when you connected it</td>
          </tr>
          <tr>
            <td>Keeping accounts safe and fixing problems</td>
            <td>Our legitimate interest in a service that works</td>
          </tr>
          <tr>
            <td>Keeping records the law asks for</td>
            <td>A legal duty</td>
          </tr>
        </tbody>
      </table>
    ),
  },
  {
    id: "share",
    title: "Who else sees it",
    body: (
      <>
        <p>We don’t sell your information, and we don’t show ads. It’s shared only with:</p>
        <ul>
          <li>
            <b>Your client or supplier,</b> when an invoice is shared. Anyone who has the link can open it, so send it only to the person it’s for.
          </li>
          <li>
            <b>People in your workspace,</b> depending on the access you gave them.
          </li>
          <li>
            <b>Resend,</b> which delivers our emails.
          </li>
          <li>
            <b>Mono,</b> if you connect your bank.
          </li>
          <li>
            <b>Google or Apple,</b> if you use them to sign in.
          </li>
          <li>
            <b>The companies that host our app and database.</b>
          </li>
          <li>
            <b>The authorities,</b> when Nigerian law requires it.
          </li>
        </ul>
        <p>Some of these companies store information outside Nigeria. When that happens, we rely on the grounds the Nigeria Data Protection Act allows.</p>
      </>
    ),
  },
  {
    id: "cookies",
    title: "Cookies",
    body: (
      <p>
        Majemu uses two kinds of cookie. One signs you in and keeps you signed in, for up to 30 days. The other is set only when you post, like or
        report something in the community, and remembers for a year that it was you. We don’t use advertising or analytics cookies. Reading this website
        or opening an invoice link doesn’t need a Majemu cookie. If you connect your bank, Mono’s own window may set cookies of its own.
      </p>
    ),
  },
  {
    id: "keep",
    title: "How long we keep it",
    body: (
      <ul>
        <li>
          <b>Waitlist details:</b> until the waitlist ends, or until you ask us to remove them.
        </li>
        <li>
          <b>Community posts:</b> until you delete them or ask us to. The scrambled network address goes after a day.
        </li>
        <li>
          <b>Account and business records:</b> while your account is open. After that we remove them, unless the law says we must keep them.
        </li>
        <li>
          <b>Sent invoices and receipts:</b> these are a record for both sides, so they can’t be edited. If one has to come down, contact us.
        </li>
      </ul>
    ),
  },
  {
    id: "safe",
    title: "How we protect it",
    body: (
      <>
        <p>
          Passwords and sign-in codes are stored scrambled, so we can’t read them. Invoice links are long and random, so they can’t be guessed. Repeated
          wrong passwords are blocked for a while.
        </p>
        <p>
          No service is perfectly secure. If a breach puts you at risk, we’ll tell the Nigeria Data Protection Commission within 72 hours of finding out,
          and tell you without delay when the risk is high.
        </p>
      </>
    ),
  },
  {
    id: "rights",
    title: "Your rights",
    body: (
      <>
        <p>Under the Nigeria Data Protection Act 2023 you can ask us to:</p>
        <ul>
          <li>show you what we hold about you, or give you a copy</li>
          <li>correct something that’s wrong</li>
          <li>delete it, or stop using it for a while</li>
          <li>stop using it where you object</li>
          <li>take back a permission you gave, such as being on the waitlist</li>
        </ul>
        <p>
          It’s free, and we’ll answer within 30 days. We may first check that it’s really you. If you’re not happy with our answer, you can complain to
          the <a href="https://ndpc.gov.ng">Nigeria Data Protection Commission</a>.
        </p>
      </>
    ),
  },
  { id: "children", title: "Children", body: <p>Majemu is for people aged 18 and over. If you think a child has given us their details, tell us and we’ll delete them.</p> },
  {
    id: "changes",
    title: "Changes and contact",
    body: (
      <>
        <p>If we change this policy, we’ll update the date at the top. If the change affects you in a real way, we’ll email you first.</p>
        <Contact />
      </>
    ),
  },
];

export default function Page() {
  return (
    <PolicyPage
      title="Privacy policy"
      summary="We collect what Majemu needs to work, we never sell it, and you can ask us to show, fix or delete it."
      object="lock"
      objectAlt="A black padlock with the Majemu mark"
      chapters={chapters}
    />
  );
}
