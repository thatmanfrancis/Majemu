import Image from "next/image";
import { Closing } from "@/components/closing";
import { ChatDemo, ReminderDemo } from "@/components/money-talk";
import { PartsDemo } from "@/components/parts-demo";
import { StructuredData } from "@/components/structured-data";
import { WaitlistButton } from "@/components/waitlist-dialog";
import { breadcrumbs, pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  path: "/why-majemu",
  title: "Why Majemu | Get paid in parts without chasing",
  description: "Move the money talk out of the chat. Send one link, and you and your client always see the same balance.",
  picture: "why",
});

export default function Page() {
  return (
    <>
      <StructuredData graph={[breadcrumbs("/why-majemu", "Why Majemu")]} />
      <div className="why">
        <div className="words">
          <section className="opening" data-tone="dark">
            <h1>Take the money talk out of the chat.</h1>
            <p>Send one link. You and your client always see the same balance.</p>
            <WaitlistButton>Join the waitlist</WaitlistButton>
          </section>
          <section className="tale in" data-tone="light">
            <h2>Nothing to scroll back for.</h2>
            <ChatDemo />
          </section>
        </div>
        {/* The invoice hangs from the black section into the white one. */}
        <div className="paper">
          <Image
            src="/objects/paper.webp"
            alt="A Majemu invoice on a long roll of paper: ₦1,200,000 agreed, two parts paid and ₦360,000 left to pay"
            width={607}
            height={1327}
            sizes="(max-width: 820px) 85vw, 45vw"
            priority
          />
        </div>
      </div>
      <section className="tales" data-tone="light" aria-label="What changes when you use Majemu">
        <PartsDemo />
        <ReminderDemo />
      </section>
      <Closing slim>Send the next one as a link.</Closing>
    </>
  );
}
