import { Community } from "@/components/community";
import { StructuredData } from "@/components/structured-data";
import { TurningObject } from "@/components/turning-object";
import { breadcrumbs, pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  path: "/community",
  title: "Community | What’s the hardest part of getting paid?",
  description: "Say what makes getting paid hard in Nigeria, reply to other people, and see what we’re thinking about next.",
  picture: "community",
});

const ideas = ["Invoices on WhatsApp", "Card payments", "PDF downloads", "Other currencies"];

export default function Page() {
  return (
    <>
      <StructuredData graph={[breadcrumbs("/community", "Community")]} />
      <Community
        picture={<TurningObject name="bubbles" alt="Three inflated speech bubbles, one white, one black and one grey" sizes="(max-width: 820px) 90vw, 43vw" />}
      />
      <section className="ideas" data-tone="light">
        <div>
          <h2>What we’re thinking about next</h2>
          <p>None of these are promised. If you need one, say so above.</p>
        </div>
        <ul>
          {ideas.map((idea) => (
            <li key={idea} className="in">
              {idea}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
