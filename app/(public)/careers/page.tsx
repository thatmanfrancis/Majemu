import Image from "next/image";
import { JobList } from "@/components/job-list";
import { StructuredData } from "@/components/structured-data";
import { contactEmail } from "@/lib/settings";
import { breadcrumbs, pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  path: "/careers",
  title: "Careers | Majemu",
  description: "See the open roles at Majemu and apply by email.",
  picture: "careers",
});

export default async function Page() {
  return (
    <>
      <StructuredData graph={[breadcrumbs("/careers", "Careers")]} />
      <section className="careers-top" data-tone="light">
        <div>
          <h1>Work at Majemu.</h1>
          <p>Help freelancers and small businesses in Nigeria get paid without the chasing.</p>
        </div>
        <Image src="/objects/key.webp" alt="A key with the Majemu mark" width={574} height={781} sizes="(max-width: 820px) 172px, 220px" priority />
      </section>
      <section className="openings" data-tone="light">
        <h2>Open roles</h2>
        <JobList />
        <div className="hello">
          <div>
            <h2>Don’t see your role?</h2>
            <p>Tell us who you are and what you’re good at.</p>
          </div>
          <a className="btn hollow" href={`mailto:${await contactEmail()}`}>
            Introduce yourself
          </a>
        </div>
      </section>
    </>
  );
}
