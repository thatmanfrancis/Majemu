import type { Metadata } from "next";
import { company } from "@/lib/company";

export const siteUrl = "https://getmajemu.com";
export const siteDescription =
  "Majemu is an invoicing app for Nigerian freelancers and small businesses. Send one invoice, get paid in parts by bank transfer, and let the reminders go out by themselves.";

export type PublicPage = {
  path: string;
  /** What the page is called in search results. */
  title: string;
  description: string;
  /** The picture in public/share that shows when someone shares the link. */
  picture: "home" | "why" | "pricing" | "community" | "company" | "careers";
};

/** Titles, the one true address, and what a shared link shows. */
export function pageMetadata({ path, title, description, picture }: PublicPage): Metadata {
  const image = { url: `/share/${picture}.jpg`, width: 1200, height: 630, alt: title };
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: "Majemu", locale: "en_NG", url: path, title, description, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

const organization = { "@id": `${siteUrl}/#organization` };

export const siteGraph = [
  {
    "@type": "Organization",
    ...organization,
    name: "Majemu",
    ...(company.legalName && { legalName: company.legalName }),
    url: siteUrl,
    logo: `${siteUrl}/icons/512.png`,
    description: siteDescription,
    ...(company.email && { email: company.email }),
    areaServed: { "@type": "Country", name: "Nigeria" },
  },
  { "@type": "WebSite", "@id": `${siteUrl}/#website`, url: siteUrl, name: "Majemu", inLanguage: "en-NG", publisher: organization },
];

export const breadcrumbs = (path: string, name: string) => ({
  "@type": "BreadcrumbList",
  itemListElement: [
    { "@type": "ListItem", position: 1, name: "Majemu", item: siteUrl },
    { "@type": "ListItem", position: 2, name, item: `${siteUrl}${path}` },
  ],
});

export const questionsGraph = (questions: { question: string; answer: string }[]) => ({
  "@type": "FAQPage",
  mainEntity: questions.map(({ question, answer }) => ({ "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer } })),
});
