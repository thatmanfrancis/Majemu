import type { CSSProperties, ReactNode } from "react";

export type Feature = { title: keyof typeof pictures; detail: string };
const order = (index: number) => ({ "--i": index }) as CSSProperties;

const pictures = {
  Quotes: (
    <div className="f-quote">
      <p>
        <span>Quote</span>
        <b>₦850,000</b>
      </p>
      <p>
        <span>Invoice</span>
        <b>₦850,000</b>
      </p>
    </div>
  ),
  Receipts: (
    <div className="f-receipt">
      <div>
        <p>
          <span>Deposit</span>
          <b>₦240,000</b>
        </p>
        <p>
          <span>Balance</span>
          <b>₦960,000</b>
        </p>
        <strong>Received</strong>
      </div>
    </div>
  ),
  Reminders: (
    <div className="f-remind">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 9.500a6 6 0 0 1 12 0c0 5.500 2 7 2 7H4s2-1.500 2-7M10 20a2.200 2.200 0 0 0 4 0" />
      </svg>
      <p>
        <span>Due tomorrow</span>
        <b>₦360,000</b>
      </p>
    </div>
  ),
  Retainers: (
    <ol className="f-months">
      {["Jan", "Feb", "Mar", "Apr", "May", "Jun"].map((month, index) => (
        <li key={month} style={order(index)}>
          {month}
        </li>
      ))}
    </ol>
  ),
  "VAT and discounts": (
    <div className="f-sum">
      {[["Work", "₦500,000"], ["Discount, 10%", "−₦50,000"], ["VAT, 7.5%", "+₦33,750"], ["Total", "₦483,750"]].map(([name, amount], index) => (
        <p key={name} style={order(index)}>
          <span>{name}</span>
          <b>{amount}</b>
        </p>
      ))}
    </div>
  ),
  "Your team": (
    <ul className="f-team">
      {["Owner", "Admin", "Staff"].map((role, index) => (
        <li key={role} style={order(index)}>
          <i>{"ATK"[index]}</i>
          {role}
        </li>
      ))}
    </ul>
  ),
} satisfies Record<string, ReactNode>;

/** One tile for each feature, with a small picture of it at work. */
export function FeatureTiles({ features }: { features: Feature[] }) {
  return (
    <ul className="bento">
      {features.map(({ title, detail }) => (
        <li key={title} className="in">
          <div className="scene" aria-hidden="true">
            {pictures[title]}
          </div>
          <h3>{title}</h3>
          <p>{detail}</p>
        </li>
      ))}
    </ul>
  );
}
