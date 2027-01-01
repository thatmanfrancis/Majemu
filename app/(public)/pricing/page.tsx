import { PricingAnswers, type Answer } from "@/components/pricing-answers";
import { StructuredData } from "@/components/structured-data";
import { TurningObject } from "@/components/turning-object";
import { WaitlistButton } from "@/components/waitlist-dialog";
import { getPlans } from "@/lib/plan-details";
import { naira, trialDays } from "@/lib/plans";
import { breadcrumbs, pageMetadata, questionsGraph } from "@/lib/site";

export const metadata = pageMetadata({
  path: "/pricing",
  title: "Pricing | Majemu",
  description: `Try any plan free for ${trialDays} days. Majemu never takes a cut of what your clients send you.`,
  picture: "pricing",
});

const answers = (priced: boolean): Answer[] => [
  {
    question: `What happens after the ${trialDays} days?`,
    answer: "You choose whether to pay. We’ll email you before the trial ends, and we never charge you without your say. If you stop, you can still open what you’ve sent.",
    picture: "trial",
  },
  { question: "Do my clients pay to use it?", answer: "No. They open your link, see what they owe and transfer to your bank.", picture: "clients" },
  ...(priced ? [] : [{ question: "When will I see the prices?", answer: "We’ll email everyone on the waitlist as soon as they’re ready.", picture: "prices" } as const]),
  { question: "Does the money pass through Majemu?", answer: "No. It goes from your client’s bank to yours. Your bank’s own charges still apply.", picture: "banks" },
];

const Tick = () => (
  <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
    <path d="M2.5 8.5l3.5 3.5 7.5-8" />
  </svg>
);

export default async function Page() {
  const plans = await getPlans();
  const questions = answers(plans.every(({ price }) => price !== null));
  return (
    <>
      <StructuredData graph={[breadcrumbs("/pricing", "Pricing"), questionsGraph(questions)]} />
      <section className="pricing" data-tone="light">
        <h1>
          <span>Pay for the app.</span> <span>Keep your payments.</span>
        </h1>
        <p className="lead">Try any plan free for {trialDays} days. We never take a cut of what your clients send you.</p>
        <TurningObject name="coins" alt="Three thick naira coins, one white, one black and one grey" sizes="(max-width: 820px) 110vw, 1240px" />
        {/* Each plan has the colour of the coin above it. */}
        <div className="plans">
          {plans.map(({ key, name, summary, price, features }, index) => (
            <article key={key}>
              <h2>{name}</h2>
              <p>{summary}</p>
              <p className="price">Free for {trialDays} days</p>
              <p className="per">{price !== null ? `Then ${naira(price)} a month` : "Then a price we’ll share before we open"}</p>
              <WaitlistButton className={index ? "btn" : "btn dark"} about={`The ${name} plan`}>
                Join the waitlist
              </WaitlistButton>
              <p className="base">{index ? `Everything in ${plans[index - 1].name}, and` : "What you get"}</p>
              <ul>
                {features.map((feature) => (
                  <li key={feature}>
                    <Tick />
                    {feature}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>
      <section className="questions" data-tone="light">
        <h2>Good to know first.</h2>
        <PricingAnswers answers={questions} />
      </section>
    </>
  );
}
