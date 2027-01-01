import type { ReactNode } from "react";
import { TurningObject } from "@/components/turning-object";
import { company } from "@/lib/company";
import type { ObjectName } from "@/lib/objects";
import { publicDetails } from "@/lib/settings";

export type Chapter = { id: string; title: string; body: ReactNode };

/** How to reach the business. Used in the last chapter of every policy. */
export async function Contact() {
  const { contactEmail: email, legalName, registration, address } = await publicDetails();
  return (
    <p>
      Email <a href={`mailto:${email}`}>{email}</a>
      {legalName && address && (
        <>
          , or write to {legalName}
          {registration && ` (${registration})`}, {address}
        </>
      )}
      .
    </p>
  );
}

/** Says something with the registered name, once there is one. */
export async function LegalName({ children, otherwise = "" }: { children: (name: string) => string; otherwise?: string }) {
  const { legalName } = await publicDetails();
  return legalName ? children(legalName) : otherwise;
}

type Props = {
  title: string;
  /** The whole policy in a sentence or two. */
  summary: string;
  object: ObjectName;
  objectAlt: string;
  chapters: Chapter[];
};

export function PolicyPage({ title, summary, object, objectAlt, chapters }: Props) {
  return (
    <>
      <section className="policy-top" data-tone="light">
        <div>
          <h1>{title}</h1>
          <p>{summary}</p>
          <p className="when">Last updated {company.policiesUpdated}</p>
        </div>
        <TurningObject name={object} alt={objectAlt} sizes="(max-width: 820px) 270px, 320px" />
      </section>
      <div className="policy" data-tone="light">
        <nav className="toc" aria-label="On this page">
          {chapters.map(({ id, title }) => (
            <a key={id} href={`#${id}`}>
              {title}
            </a>
          ))}
        </nav>
        <div>
          {chapters.map(({ id, title, body }) => (
            <section key={id} id={id}>
              <h2>{title}</h2>
              {body}
            </section>
          ))}
        </div>
      </div>
    </>
  );
}
