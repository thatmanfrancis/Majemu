import { jobs } from "@/lib/careers";
import { getPlans } from "@/lib/plan-details";
import { naira, trialDays } from "@/lib/plans";
import { contactEmail } from "@/lib/settings";
import { siteDescription, siteUrl } from "@/lib/site";

export const dynamic = "force-static";
// Like the public pages, in case another copy of the app is where the contact address was changed.
export const revalidate = 300;

/** A plain summary for AI assistants, following llmstxt.org. Keep it true to what the site says. */
export async function GET() {
  const plans = await getPlans();
  const text = `# Majemu

> ${siteDescription}

Majemu isn't open yet. People can join the waitlist at ${siteUrl}/#waitlist.

- Made for: freelancers, agencies and small businesses in Nigeria who bill clients in naira.
- How it works: the business sends one invoice link. The client opens it without an account and pays by bank transfer, all at once or in agreed parts. The balance goes down as payments are confirmed.
- Invoices can repeat every month, and reminder emails go out a day or two before a payment is due.
- Money goes straight from the client's bank to the business's bank. Majemu is not a bank or a payment processor, never holds money and takes no cut of payments.
- Not available yet: card payments, invoices on WhatsApp, PDF downloads and currencies other than naira.
- The name comes from májẹ̀mú, the Yoruba word for a covenant.

## Plans

Every plan starts with a free trial of ${trialDays} days.

${plans.map(({ name, summary, price, features }) => `- ${name}: ${summary} ${price !== null ? `${naira(price)} a month` : "Price not announced yet"}. Includes ${features.join(", ")}.`).join("\n")}

Each plan includes everything in the one before it.

## Pages

- [Why Majemu](${siteUrl}/why-majemu): what it replaces and why
- [Pricing](${siteUrl}/pricing): plans, the free trial and common questions
- [Community](${siteUrl}/community): the ideas that people want built next, with a vote of up to three coins each
- [Company](${siteUrl}/company): what Majemu promises
- [Careers](${siteUrl}/careers): ${jobs.length ? `open roles: ${jobs.map(({ title, where }) => `${title} (${where})`).join(", ")}` : "no open roles right now"}

## Optional

- [Privacy policy](${siteUrl}/privacy)
- [Terms and conditions](${siteUrl}/terms)
- [Refund policy](${siteUrl}/refunds)

Contact: ${await contactEmail()}
`;
  return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
