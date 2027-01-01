/** Every plan starts with this many free days. */
export const trialDays = 30;

export const planKeys = ["solo", "regular", "team"] as const;
export type PlanKey = (typeof planKeys)[number];
export type Plan = {
  key: PlanKey;
  name: string;
  summary: string;
  /** In whole naira a month. Without one, the website says that the price is coming. */
  price: number | null;
  /** What this plan adds to the one before it. */
  features: string[];
};

/** "₦5,000" */
export const naira = (amount: number) => `₦${amount.toLocaleString("en-US")}`;

// How the plans start out. An admin can change them, so read them with `getPlans` from lib/plan-details.ts.
export const startingPlans: Plan[] = [
  {
    key: "solo",
    name: "Solo",
    summary: "For freelancers who bill job by job.",
    price: null,
    features: ["Quotes and invoices on one link", "Deposits and installments", "Receipts for confirmed payments", "VAT and discounts"],
  },
  {
    key: "regular",
    name: "Regular",
    summary: "For clients who come back.",
    price: null,
    features: ["Invoices that go out every month", "Reminders before a payment is due", "Bank transfer matching"],
  },
  {
    key: "team",
    name: "Team",
    summary: "For businesses with staff.",
    price: null,
    features: ["Admins and staff", "Access set for each person", "Expenses next to your income"],
  },
];
