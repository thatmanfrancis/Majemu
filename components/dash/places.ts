import type { GlyphName } from "@/components/dash/icons";

export type Place = { name: string; short?: string; href: string; icon: GlyphName };
export type Group = { name: string; places: Place[] };

const home: Place = { name: "Home", href: "/desk", icon: "home" };
const invoices: Place = { name: "Invoices", href: "/desk/invoices", icon: "invoice" };
const quotes: Place = { name: "Quotes", href: "/desk/quotes", icon: "quote" };
const monthly: Place = { name: "Monthly invoices", short: "Monthly", href: "/desk/monthly", icon: "repeat" };
const money: Place = { name: "Money", href: "/desk/money", icon: "money" };
const expenses: Place = { name: "Expenses", href: "/desk/expenses", icon: "expense" };
const clients: Place = { name: "Clients", href: "/desk/clients", icon: "person" };
const items: Place = { name: "Items", href: "/desk/items", icon: "item" };
export const settings: Place = { name: "Settings", href: "/desk/settings", icon: "settings" };

/** Where this person can go: the groups in the sidebar, the tabs at the bottom of a phone, and what is left for the More drawer. */
export function placesFor({ staff, addsExpenses }: { staff: boolean; addsExpenses: boolean }) {
  const spending = addsExpenses ? [expenses] : [];
  const groups: Group[] = staff
    ? [
        { name: "Get paid", places: [invoices, quotes] },
        ...(addsExpenses ? [{ name: "Keep track", places: spending }] : []),
        { name: "Saved", places: [clients, items] },
      ]
    : [
        { name: "", places: [home] },
        { name: "Get paid", places: [invoices, quotes, monthly] },
        { name: "Keep track", places: [money, expenses] },
        { name: "Saved", places: [clients, items] },
      ];
  const tabs = staff ? [invoices, clients, ...(addsExpenses ? spending : [items])] : [home, invoices, money];
  const rest = [...groups.flatMap(({ places }) => places), ...(staff ? [] : [settings])].filter((place) => !tabs.includes(place));
  return { groups, tabs, rest };
}

/** Which way a page moves in: further in, back out, or sideways to a neighbour. `order` holds the addresses from left to right. */
export function moveBetween(from: string, to: string, order: string[]) {
  const level = (path: string) => (path === "/desk" ? 2 : path.split("/").length - 1);
  if (level(from) !== level(to)) return level(to) > level(from) ? "in" : "out";
  const place = (path: string) => (order.includes(path) ? order.indexOf(path) : order.length);
  return place(to) >= place(from) ? "right" : "left";
}
