import type { Metadata } from "next";
import { Expenses, type Expense } from "@/components/dash/expenses";
import { today } from "@/lib/dash/display";
import { openBusiness } from "@/lib/dash/session";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Expenses" };
const pageSize = 50;

export default async function ExpensesPage({ searchParams }: PageProps<"/desk/expenses">) {
  const { business, base, canManage } = await openBusiness("expenses");
  const { invoice, open, pages } = await searchParams;
  const invoices = (
    await prisma.invoice.findMany({
      where: { businessId: business.id, type: "INVOICE", status: { not: "VOID" }, recurringTemplate: { is: null } },
      orderBy: { createdAt: "desc" },
      take: 200,
      select: { id: true, number: true, client: { select: { name: true } } },
    })
  ).map(({ id, number, client }) => ({ id, name: `${client.name}, ${number}` }));
  // Staff can add an expense but the list is for owners and admins.
  if (!canManage) return <Expenses base={base} invoices={invoices} currency={business.currency} canManage={false} expenses={[]} more={false} pages={1} />;

  const invoiceId = typeof invoice === "string" && invoice ? invoice : undefined;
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
  const start = new Date(`${today().slice(0, 7)}-01`);
  const [rows, month, linked] = await Promise.all([
    prisma.expense.findMany({
      where: { businessId: business.id, invoiceId },
      orderBy: [{ incurredOn: "desc" }, { id: "desc" }],
      take: shown * pageSize + 1,
      select,
    }),
    prisma.expense.aggregate({
      where: {
        businessId: business.id,
        currency: business.currency,
        voidedAt: null,
        incurredOn: { gte: start, lt: new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1)) },
      },
      _sum: { amount: true },
    }),
    typeof open === "string" ? prisma.expense.findFirst({ where: { id: open, businessId: business.id }, select }) : null,
  ]);
  const plain = ({ amount, ...row }: (typeof rows)[number]): Expense => ({ ...row, amount: amount.toString() });
  return (
    <Expenses
      key={invoiceId}
      base={base}
      invoices={invoices}
      invoiceId={invoiceId}
      currency={business.currency}
      canManage
      expenses={rows.slice(0, shown * pageSize).map(plain)}
      more={rows.length > shown * pageSize}
      pages={shown}
      spent={(month._sum.amount ?? 0n).toString()}
      linked={linked ? plain(linked) : undefined}
    />
  );
}
