import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";
import { trialDays } from "@/lib/plans";

const order = (index: number) => ({ "--i": index }) as CSSProperties;

const pictures = {
  trial: (
    <div className="a-days">
      <div>
        {Array.from({ length: trialDays }, (_, index) => (
          <i key={index} style={order(index)} />
        ))}
      </div>
      <p>
        <span>Day 1</span>
        <span>You decide</span>
      </p>
    </div>
  ),
  clients: (
    <p className="a-zero">
      ₦0.00<span>for your client</span>
    </p>
  ),
  prices: <Image className="a-mail" src="/objects/mail.webp" alt="" width={863} height={654} sizes="320px" />,
  banks: (
    <div className="a-banks">
      <p>Your client’s bank</p>
      <div>
        <Image src="/objects/coin.webp" alt="" width={488} height={528} sizes="96px" />
      </div>
      <p>Your bank</p>
    </div>
  ),
} satisfies Record<string, ReactNode>;

export type Answer = { question: string; answer: string; picture: keyof typeof pictures };

/** One tile for each question, with the answer drawn above it. */
export function PricingAnswers({ answers }: { answers: Answer[] }) {
  return (
    <ul className="answers">
      {answers.map(({ question, answer, picture }) => (
        <li key={question} className={`in ${picture}`}>
          <div className="scene" aria-hidden="true">
            {pictures[picture]}
          </div>
          <h3>{question}</h3>
          <p>{answer}</p>
        </li>
      ))}
    </ul>
  );
}
