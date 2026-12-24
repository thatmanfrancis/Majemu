import Image from "next/image";
import { Closing } from "@/components/closing";
import { StructuredData } from "@/components/structured-data";
import { TurningObject } from "@/components/turning-object";
import { breadcrumbs, pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  path: "/company",
  title: "Company | Majemu",
  description: "Every job starts with a promise. Majemu is the place where you and your client keep yours, built in Nigeria.",
  picture: "company",
});

const promises = [
  { title: "Your money never touches us.", detail: "Clients transfer straight to your bank account.", picture: "banks", alt: "A naira coin passing between two bank buildings" },
  { title: "What you agreed stays agreed.", detail: "Once an invoice is sent, its price and terms are locked.", picture: "sealed", alt: "An agreed price list with a padlock in front of it" },
  { title: "Both sides see the same page.", detail: "You and your client open the same link.", picture: "phones", alt: "Two phones showing the same invoice, with ₦360,000 left to pay" },
  { title: "If we’re not sure, we ask.", detail: "A transfer that doesn’t clearly match waits for you to check it.", picture: "ask", alt: "A large question mark next to a naira coin" },
];

export default function Page() {
  return (
    <>
      <StructuredData graph={[breadcrumbs("/company", "Company")]} />
      <section className="promise" data-tone="dark">
        <h1>Every job starts with a promise.</h1>
        <TurningObject name="links" alt="Two chain links joined together, one white and one metal" sizes="(max-width: 820px) 100vw, 1180px" />
        <p>
          <b lang="yo">Májẹ̀mú</b> is the Yoruba word for a covenant. We’re building the place where you and your client keep yours.
        </p>
      </section>
      <section className="vows" data-tone="light" aria-label="What we promise">
        {promises.map(({ title, detail, picture, alt }) => (
          <div key={title} className="in">
            <Image src={`/objects/${picture}.webp`} alt={alt} width={1400} height={1050} sizes="(max-width: 820px) 92vw, 44vw" />
            <h2>{title}</h2>
            <p>{detail}</p>
          </div>
        ))}
      </section>
      <Closing slim>Built in Nigeria, for people who work for themselves.</Closing>
    </>
  );
}
