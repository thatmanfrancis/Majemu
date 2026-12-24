import { Contact, PolicyPage, type Chapter } from "@/components/policy-page";
import { company } from "@/lib/company";
import { trialDays } from "@/lib/plans";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  path: "/refunds",
  title: "Refund policy | Majemu",
  description: "When Majemu gives your money back, and who to ask when you paid a business through an invoice.",
  picture: "home",
});

const chapters: Chapter[] = [
  {
    id: "which",
    title: "Who did you pay?",
    body: (
      <>
        <h3>A business that sent you an invoice</h3>
        <p>
          <b>Ask that business.</b> Your transfer went straight to their bank account. It never came to Majemu, so we can’t send it back or reverse it.
        </p>
        <h3>Majemu, for a plan</h3>
        <p>
          <b>Ask us.</b> The rest of this page is for you.
        </p>
      </>
    ),
  },
  {
    id: "now",
    title: "Right now",
    body: <p>Majemu has no paid plans yet, so nobody has been charged. This is how refunds will work when plans start.</p>,
  },
  {
    id: "trial",
    title: "The free trial",
    body: (
      <p>
        Every plan starts with {trialDays} free days. We’ll email you before they end, and we won’t charge you unless you choose to carry on. If you
        do, your {company.refundDays} days to change your mind start when you pay.
      </p>
    ),
  },
  {
    id: "full",
    title: "When you get it all back",
    body: (
      <ul>
        <li>You change your mind within {company.refundDays} days of paying for your first plan.</li>
        <li>We charged you twice, or charged the wrong amount. You get back whatever you shouldn’t have paid.</li>
        <li>We charged you after you cancelled.</li>
      </ul>
    ),
  },
  {
    id: "part",
    title: "When you get some of it back",
    body: <p>If Majemu doesn’t work the way we said it would and we can’t fix it in a reasonable time, we’ll refund you for the time you couldn’t use it.</p>,
  },
  {
    id: "cancel",
    title: "If you cancel",
    body: (
      <p>
        You can cancel at any time. Your plan runs to the end of the time you’ve paid for, and you won’t be charged again. After the first{" "}
        {company.refundDays} days, we don’t refund the days left over, unless one of the reasons above applies.
      </p>
    ),
  },
  {
    id: "how",
    title: "How to ask",
    body: (
      <>
        <ol>
          <li>Tell us the email address on your account, the date you were charged and what went wrong.</li>
          <li>We’ll reply within 3 working days.</li>
          <li>If it’s a yes, we’ll send the money back the way you paid within 7 working days. Your bank may take a little longer to show it.</li>
        </ol>
        <Contact />
      </>
    ),
  },
  {
    id: "rights",
    title: "Your rights",
    body: (
      <p>
        This policy adds to your rights under Nigerian law and doesn’t replace them. If we can’t settle it, you can complain to the{" "}
        <a href="https://fccpc.gov.ng">Federal Competition and Consumer Protection Commission</a>.
      </p>
    ),
  },
];

export default function Page() {
  return (
    <PolicyPage
      title="Refund policy"
      summary={`Change your mind within ${company.refundDays} days of paying for your first plan and you get it all back.`}
      object="coin"
      objectAlt="A black naira coin"
      chapters={chapters}
    />
  );
}
