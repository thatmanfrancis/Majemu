import type { Prisma } from "@prisma/client";
import type { Metadata } from "next";
import { Expenses, type Expense } from "@/components/dash/expenses";
import { today } from "@/lib/dash/display";
import { openBusiness } from "@/lib/dash/session";
import { getSpending } from "@/lib/financial-overview";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Expenses" };
const pageSize = 50;

export default async function ExpensesPage({ searchParams }: PageProps<"/desk/expenses">) {
  const { user, business, base, canManage } = await openBusiness("expenses");
  const { invoice, category, q, open, pages, add } = await searchParams;
  const invoices = (
    await prisma.invoice.findMany({
      where: { businessId: business.id, type: "INVOICE", status: { not: "VOID" }, recurringTemplate: { is: null } },
      orderBy: { createdAt: "desc" },
      take: 200,
      select: { id: true, number: true, client: { select: { name: true } } },
    })
  ).map(({ id, number, client }) => ({ id, name: `${client.name}, ${number}` }));
  const adding = add === "1";
  // Staff can add an expense but the list is for owners and admins.
  if (!canManage) return <Expenses key={String(adding)} base={base} invoices={invoices} currency={business.currency} canManage={false} expenses={[]} more={false} pages={1} adding={adding} />;

  const typed = (value: unknown) => (typeof value === "string" && value.trim().slice(0, 128)) || undefined;
  const filters = { category: typed(category), invoice: typed(invoice), q: typed(q) };
  const shown = Math.min(Math.max(Number(pages) || 1, 1), 40);
  const select = {
    id: true,
    amount: true,
    currency: true,
    incurredOn: true,
    vendor: true,
    category: true,
    notes: true,
    voidedAt: true,
    invoiceId: true,
    invoice: { select: { number: true, client: { select: { name: true } } } },
    receipt: { select: { contentType: true, size: true } },
  } as const;
  // Prisma leaves % and _ as they are, and to Postgres they stand for any letters.
  const word = { contains: (filters.q ?? "").replace(/[\\%_]/g, "\\$&"), mode: "insensitive" as const };
  const where: Prisma.ExpenseWhereInput = {
    businessId: business.id,
    invoiceId: filters.invoice,
    // Categories are typed by hand, so capitals don't matter.
    category: filters.category && { equals: filters.category.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" },
    OR: filters.q ? [{ vendor: word }, { notes: word }, { category: word }] : undefined,
  };
  const month = today().slice(0, 7);
  const before = new Date(Date.parse(`${month}-01`) - 1).toISOString().slice(0, 7);
  const [rows, days, spending, last, kinds, linked] = await Promise.all([
    prisma.expense.findMany({ where, orderBy: [{ incurredOn: "desc" }, { id: "desc" }], take: shown * pageSize + 1, select }),
    prisma.expense.groupBy({ by: ["incurredOn"], where: { ...where, currency: business.currency, voidedAt: null }, _sum: { amount: true } }),
    getSpending(business.id, user.id, month, business.currency),
    getSpending(business.id, user.id, before, business.currency),
    prisma.expense.groupBy({ by: ["category"], where: { businessId: business.id }, orderBy: { category: "asc" } }),
    typeof open === "string" ? prisma.expense.findFirst({ where: { id: open, businessId: business.id }, select }) : null,
  ]);
  const totals: Record<string, bigint> = {};
  for (const { incurredOn, _sum } of days) {
    const key = incurredOn.toISOString().slice(0, 7);
    totals[key] = (totals[key] ?? 0n) + (_sum.amount ?? 0n);
  }
  const categories = [...new Map(kinds.map(({ category: name }) => [name.trim().toLowerCase(), name.trim()])).values()].sort((one, other) => one.localeCompare(other));
  const sum = (list: { amount: string }[]) => list.reduce((all, { amount }) => all + BigInt(amount), 0n).toString();
  const plain = ({ amount, ...row }: (typeof rows)[number]): Expense => ({ ...row, amount: amount.toString() });
  return (
    <Expenses
      key={`${filters.invoice}-${filters.category}-${adding}`}
      base={base}
      invoices={invoices}
      currency={business.currency}
      canManage
      expenses={rows.slice(0, shown * pageSize).map(plain)}
      more={rows.length > shown * pageSize}
      pages={shown}
      filters={{ ...filters, category: categories.find((name) => name.toLowerCase() === filters.category?.toLowerCase()) ?? filters.category }}
      categories={categories}
      totals={Object.fromEntries(Object.entries(totals).map(([key, amount]) => [key, amount.toString()]))}
      figures={kinds.length ? { spent: sum(spending!), before: sum(last!), spending: spending! } : undefined}
      linked={linked ? plain(linked) : undefined}
      adding={adding}
    />
  );
}
