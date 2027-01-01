import type { CampaignAudience, CampaignStatus, WaitlistRole } from "@prisma/client";
import { showMoment, today } from "@/lib/dash/display";

/** 1,284 */
export const number = (amount: number) => amount.toLocaleString("en-US");

/** 1 person, or 1,284 people */
export const counted = (amount: number, one: string, many = `${one}s`) => `${number(amount)} ${amount === 1 ? one : many}`;

/** Today, yesterday, or the day. `inside` is for the middle of a sentence. */
export const showAgo = (date: Date | string, inside = false) => {
  const days = Math.round((Date.parse(today()) - Date.parse(new Date(new Date(date).getTime() + 3_600_000).toISOString().slice(0, 10))) / 86_400_000);
  const near = ["Today", "Yesterday"][days];
  return near ? (inside ? near.toLowerCase() : near) : showMoment(date);
};

export const roleNames: Record<WaitlistRole, string> = { FREELANCER: "Freelancers", AGENCY: "Agencies", BUSINESS: "Businesses", OTHER: "Something else" };
const oneRole: Record<WaitlistRole, string> = { FREELANCER: "Freelancer", AGENCY: "Agency", BUSINESS: "Business", OTHER: "Something else" };
/** What one person does, in their own words when they picked something else. */
export const whatTheyDo = ({ role, roleOther }: { role: WaitlistRole; roleOther: string | null }) => roleOther || oneRole[role];

export const audienceNames: Record<CampaignAudience, string> = { WAITLIST: "The waitlist", ACCOUNTS: "People with an account", EVERYONE: "Everyone" };
export const campaignStates: Record<CampaignStatus, string> = { DRAFT: "Draft", SENDING: "Sending", PAUSED: "Paused", SENT: "Sent" };

const emailNames: Record<string, string> = {
  invoice_sent: "Invoice or quote link",
  invoice_opened: "Invoice was opened",
  quote_accepted: "Client said yes to a quote",
  payment_receipt: "Payment receipt",
  payment_reminder: "Payment reminder",
  recurring_invoice: "Monthly invoice",
  team_invite: "Team invite",
  transfer_reported: "Client says they paid",
  transfer_confirmed: "Bank confirmed a payment",
  transfer_review: "Payment to check",
};
/** What an email is about. One without a name here still reads well enough: transfer_reported becomes Transfer reported. */
export const emailName = (event: string) => emailNames[event] ?? (event[0]?.toUpperCase() ?? "") + event.slice(1).replaceAll("_", " ");

type Query = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";
/** What the address asks for: words to look for, and a page number. */
export const readQuery = (query: Query) => ({ search: one(query.q).trim().slice(0, 100), page: Math.trunc(Number(one(query.page))) || 1, show: one(query.show), by: one(query.by), person: one(query.person) });

/** An address with only the parts that say something. */
export function listPath(path: string, parts: Record<string, string | number | undefined>) {
  const query = new URLSearchParams(Object.entries(parts).flatMap(([key, value]) => (value ? [[key, String(value)]] : [])));
  return query.size ? `${path}?${query}` : path;
}
