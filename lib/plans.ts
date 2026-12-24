/** Every plan starts with this many free days. */
export const trialDays = 30;

// The pricing page reads everything from here. A plan with no price says that the price is coming.
export type Plan = {
  name: string;
  summary: string;
  /** For example "₦5,000". */
  price: string | null;
  /** For example "a month". */
  per: string | null;
  /** What this plan adds to the one before it. */
  features: string[];
};

export const plans: Plan[] = [
  {
    name: "Solo",
    summary: "For freelancers who bill job by job.",
    price: null,
    per: null,
    features: ["Quotes and invoices on one link", "Deposits and installments", "Receipts for confirmed payments", "VAT and discounts"],
  },
  {
    name: "Regular",
    summary: "For clients who come back.",
    price: null,
    per: null,
    features: ["Invoices that go out every month", "Reminders before a payment is due", "Bank transfer matching"],
  },
  {
    name: "Team",
    summary: "For businesses with staff.",
    price: null,
    per: null,
    features: ["Admins and staff", "Access set for each person", "Expenses next to your income"],
  },
];
