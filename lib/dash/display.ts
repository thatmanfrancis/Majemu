import { hundredths } from "@/lib/format-money";

const symbols: Record<string, string> = { NGN: "₦", USD: "$", GBP: "£", EUR: "€" };

/** ₦180,000, or ₦180,000.50 when there are kobo. */
export function money(minor: string | bigint, currency = "NGN") {
  const value = BigInt(minor);
  const size = value < 0n ? -value : value;
  const kobo = size % 100n;
  return `${value < 0n ? "−" : ""}${symbols[currency] ?? `${currency} `}${(size / 100n).toLocaleString("en-US")}${kobo ? `.${kobo.toString().padStart(2, "0")}` : ""}`;
}

/** ₦250K or ₦1.5M, for the side of a chart. Takes whole naira, not kobo. */
export const shortMoney = (amount: number, currency = "NGN") =>
  `${symbols[currency] ?? `${currency} `}${amount.toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 2 })}`;

/** An amount as someone would type it, such as 180,000. */
export const typedAmount = (minor: string | bigint) => money(minor, "NGN").slice(1);
/** What someone typed, in kobo. Null when it isn't an amount. */
export const readAmount = (typed: string) => hundredths(typed.replaceAll(",", "").trim());

const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// Written by hand because browsers and Node.js don't always format dates the same way.
const parts = (value: Date | string, zone: "date" | "lagos") => {
  const at = new Date(value);
  return new Date(at.getTime() + (zone === "lagos" ? 60 * 60_000 : 0));
};
const written = (at: Date, long: boolean) => {
  const month = months[at.getUTCMonth()];
  // A year only helps when the date is far away.
  const now = parts(new Date(), "lagos");
  const near = at.getUTCFullYear() === now.getUTCFullYear() || Math.abs(at.getTime() - now.getTime()) < 120 * 86_400_000;
  const year = near ? "" : ` ${at.getUTCFullYear()}`;
  return `${at.getUTCDate()} ${long ? month : month.slice(0, 3)}${year}`;
};
const clock = (at: Date) => {
  const minutes = at.getUTCMinutes();
  return `${at.getUTCHours() % 12 || 12}${minutes ? `:${String(minutes).padStart(2, "0")}` : ""} ${at.getUTCHours() < 12 ? "AM" : "PM"}`;
};

/** A calendar date, such as a due date. */
export const showDay = (date: Date | string, long = false) => written(parts(date, "date"), long);
/** The day something happened, in Nigeria. */
export const showMoment = (date: Date | string, long = false) => written(parts(date, "lagos"), long);
/** The day and time something happened, in Nigeria. */
export const showTime = (date: Date | string, long = false) => `${showMoment(date, long)}, ${clock(parts(date, "lagos"))}`;
/** 2026-12 as December 2026 */
export const showMonth = (month: string) => `${months[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
/** December, or December 2025 when it isn't this year. */
export const nearMonth = (month: string) => (month.slice(0, 4) === today().slice(0, 4) ? monthName(`${month}-01`) : showMonth(month));
export const monthName = (date: Date | string) => months[new Date(date).getUTCMonth()];
/** Today in Nigeria, as a date box wants it. */
export const today = () => parts(new Date(), "lagos").toISOString().slice(0, 10);

export const dayAfter = (day: string, days = 1) => new Date(Date.parse(day) + days * 86_400_000).toISOString().slice(0, 10);

export const initials = (name: string) => {
  const words = name.trim().split(/\s+/);
  return ((words[0]?.[0] ?? "") + (words.length > 1 ? words[words.length - 1][0] : (words[0]?.[1] ?? ""))).toUpperCase();
};

export const methods: Record<string, string> = { TRANSFER: "Bank transfer", CASH: "Cash", CARD: "Card", MANUAL: "Other" };
export const count = (amount: number, one: string, many = `${one}s`) => `${amount} ${amount === 1 ? one : many}`;
/** The expenses of one category. */
export const categoryPath = (category: string) => `/desk/expenses?category=${encodeURIComponent(category)}`;
