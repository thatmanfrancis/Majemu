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
    title: "Who this covers",
    body: (
      <>
        <p>This policy covers payments to Majemu for a plan. We have no paid plans yet, so nobody has been charged. It applies once plans start.</p>
        <p>
          <b>If you paid a business through an invoice,</b> ask that business for a refund. Your transfer went straight to their bank account, so we can’t send
          it back or reverse it.
        </p>
      </>
    ),
  },
  {
    id: "trial",
    title: "Free trial",
    body: <p>Every plan starts with {trialDays} free days. We’ll email you before they end, and we won’t charge you unless you choose to continue.</p>,
  },
  {
    id: "full",
    title: "Full refunds",
    body: (
      <>
        <p>We’ll refund you in full if:</p>
        <ul>
          <li>you change your mind within {company.refundDays} days of paying for your first plan</li>
          <li>we charge you twice, or after you cancelled</li>
        </ul>
        <p>If we charge the wrong amount, we’ll refund the difference.</p>
      </>
    ),
  },
  {
    id: "part",
    title: "Partial refunds",
    body: <p>If Majemu doesn’t work as we said it would and we can’t fix it in a reasonable time, we’ll refund you for the time you couldn’t use it.</p>,
  },
  {
    id: "cancel",
    title: "Cancelling",
    body: (
      <p>
        You can cancel at any time. Your plan runs to the end of the time you’ve paid for, and we won’t charge you again. After the first {company.refundDays}{" "}
        days, we don’t refund the days left over, unless one of the reasons above applies.
      </p>
    ),
  },
  {
    id: "how",
    title: "How to ask",
    body: (
      <>
        <p>Send us the email address on your account, the date you were charged and what went wrong.</p>
        <Contact />
        <p>
          We’ll reply within 3 working days. If we approve the refund, we’ll return the money the way you paid within 7 working days. Your bank may take a
          little longer to show it.
        </p>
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
