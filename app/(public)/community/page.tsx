import Image from "next/image";
import { CoinBoard } from "@/components/coin-board";
import { StructuredData } from "@/components/structured-data";
import { SuggestIdea } from "@/components/suggest-idea";
import { TurningObject } from "@/components/turning-object";
import { currentVisitor, readBoard } from "@/lib/community";
import { breadcrumbs, pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  path: "/community",
  title: "Community | Put your coin on what Majemu builds next",
  description: "You get three free coins. Put them on the ideas you want Majemu to build next, or suggest one of your own.",
  picture: "community",
});

const built = [
  { name: "One link for every invoice", picture: "links", width: 1360, height: 699 },
  { name: "Payment in parts", picture: "coins", width: 1394, height: 709 },
  { name: "Reminders by email", picture: "mail", width: 863, height: 654 },
  { name: "Receipts", picture: "paper", width: 607, height: 1327 },
];

export default async function Page() {
  return (
    <>
      <StructuredData graph={[breadcrumbs("/community", "Community")]} />
      <CoinBoard first={await readBoard(await currentVisitor())} />
      <section className="missing" data-tone="light">
        <TurningObject name="bubbles" alt="Three inflated speech bubbles, one white, one black and one grey" sizes="(max-width: 820px) 90vw, 480px" />
        <div>
          <h2>Missing something? Put it on the table.</h2>
          <SuggestIdea />
        </div>
      </section>
      <section className="built" data-tone="light">
        <h2>Already built.</h2>
        <ul>
          {built.map(({ name, picture, ...size }) => (
            <li key={name} className="in">
              <Image src={`/objects/${picture}.webp`} alt="" {...size} sizes="(max-width: 820px) 40vw, 260px" />
              <b>{name}</b>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
