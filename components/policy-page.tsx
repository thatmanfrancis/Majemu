import type { ReactNode } from "react";
import { TurningObject } from "@/components/turning-object";
import { company, policiesAreDraft } from "@/lib/company";
import type { ObjectName } from "@/lib/objects";

export type Chapter = { id: string; title: string; body: ReactNode };

/** How to reach the business. Used in the last chapter of every policy. */
export function Contact() {
  if (!company.email) return <p>We’re adding our contact details here before Majemu opens.</p>;
  return (
    <p>
      Email <a href={`mailto:${company.email}`}>{company.email}</a>
      {company.legalName && company.address && (
        <>
          , or write to {company.legalName}
          {company.registration && ` (${company.registration})`}, {company.address}
        </>
      )}
      .
    </p>
  );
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
          <div>
            <h1>{title}</h1>
            <p>{summary}</p>
            <p className="when">
              Updated {company.policiesUpdated}.{policiesAreDraft && " Draft until our business name and address are added."}
            </p>
          </div>
          <TurningObject name={object} alt={objectAlt} sizes="(max-width: 820px) 80vw, 560px" />
        </div>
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
