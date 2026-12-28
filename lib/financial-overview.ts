import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { workspaceAccess } from "@/lib/workspaces";
import type { z } from "zod";
import type { financialActivityCursorSchema, financialActivityQuerySchema } from "@/validations/expenses";

const lagosOffset = 60 * 60_000;
const dateOnly = (date: Date) => date.toISOString().slice(0, 10);
const localDate = (date: Date) => dateOnly(new Date(date.valueOf() + lagosOffset));
export const currentFinancialMonth = () => localDate(new Date()).slice(0, 7);

function monthBounds(month: string) {
  const start = new Date(month + "-01");
  const next = new Date(start);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return {
    calendar: { gte: start, lt: next },
    instant: { gte: new Date(start.valueOf() - lagosOffset), lt: new Date(next.valueOf() - lagosOffset) },
  };
}

function cashFilters(businessId: string, month: string) {
  const { calendar, instant } = monthBounds(month);
  return {
    payments: { status: "SUCCESS", paidAt: instant, invoice: { businessId, type: "INVOICE" } },
    expenses: { businessId, voidedAt: null, incurredOn: calendar },
    refunds: { status: "SUCCEEDED", completedAt: instant, payment: {
      status: "SUCCESS", invoice: { businessId, type: "INVOICE" },
    } },
  } satisfies {
    payments: Prisma.PaymentWhereInput;
    expenses: Prisma.ExpenseWhereInput;
    refunds: Prisma.PaymentRefundWhereInput;
  };
}

async function authorizedWorkspace(tx: Prisma.TransactionClient, businessId: string, userId: string) {
  return tx.business.findFirst({
    where: { id: businessId, ...workspaceAccess(userId, "manage") },
    select: { currency: true },
  });
}

export async function getFinancialOverview(businessId: string, userId: string, month: string) {
  return prisma.$transaction(async (tx) => {
    const workspace = await authorizedWorkspace(tx, businessId, userId);
    if (!workspace) return null;
    const where = cashFilters(businessId, month);
    const payments = await tx.payment.groupBy({ by: ["currency"], where: where.payments, _sum: { amount: true } });
    const expenses = await tx.expense.groupBy({ by: ["currency"], where: where.expenses, _sum: { amount: true } });
    const refunds = await tx.$queryRaw<{ currency: string; amount: string }[]>`
      SELECT p.currency, SUM(r.amount)::numeric(40, 0)::text AS amount
      FROM "PaymentRefund" r JOIN "Payment" p ON p.id=r."paymentId" JOIN "Invoice" i ON i.id=p."invoiceId"
      WHERE i."businessId"=${businessId} AND i.type='INVOICE' AND p.status='SUCCESS' AND r.status='SUCCEEDED'
        AND r."completedAt">=${where.refunds.completedAt.gte} AND r."completedAt"<${where.refunds.completedAt.lt}
      GROUP BY p.currency
    `;
    const outstanding = await tx.invoice.groupBy({
      by: ["currency"],
      where: { businessId, type: "INVOICE", status: { in: ["SENT", "PART_PAID"] }, balance: { gt: 0n } },
      _sum: { balance: true },
    });
    const currencies = new Set([workspace.currency, ...[payments, expenses, refunds, outstanding].flatMap(rows => rows.map(row => row.currency))]);
    return {
      month, timeZone: "Africa/Lagos", outstandingAsOf: new Date(),
      totals: [...currencies].sort().map(currency => {
        const moneyIn = payments.find(row => row.currency === currency)?._sum.amount ?? 0n;
        const spent = expenses.find(row => row.currency === currency)?._sum.amount ?? 0n;
        const refunded = BigInt(refunds.find(row => row.currency === currency)?.amount ?? 0);
        return {
          currency, moneyIn: moneyIn.toString(), expenses: spent.toString(), refunds: refunded.toString(),
          netCashFlow: (moneyIn - spent - refunded).toString(),
          outstandingInvoices: (outstanding.find(row => row.currency === currency)?._sum.balance ?? 0n).toString(),
        };
      }),
    };
  }, { isolationLevel: "RepeatableRead" });
}

/** What came in and what went out (spending and refunds) each month, from one month to another, in one currency. */
export async function getMonthlyFlow(businessId: string, userId: string, from: string, to: string, currency: string) {
  return prisma.$transaction(async (tx) => {
    if (!await authorizedWorkspace(tx, businessId, userId)) return null;
    const first = monthBounds(from);
    const last = monthBounds(to);
    const rows = await tx.$queryRaw<{ month: string; moneyIn: string; moneyOut: string }[]>`
      WITH flow AS (
        SELECT (p."paidAt" + interval '1 hour')::date AS day, p.amount AS "in", 0 AS "out"
        FROM "Payment" p JOIN "Invoice" i ON i.id = p."invoiceId"
        WHERE i."businessId" = ${businessId} AND i.type = 'INVOICE' AND p.status = 'SUCCESS' AND p.currency = ${currency}
          AND p."paidAt" >= ${first.instant.gte} AND p."paidAt" < ${last.instant.lt}
        UNION ALL
        SELECT (r."completedAt" + interval '1 hour')::date, 0, r.amount
        FROM "PaymentRefund" r JOIN "Payment" p ON p.id = r."paymentId" JOIN "Invoice" i ON i.id = p."invoiceId"
        WHERE i."businessId" = ${businessId} AND i.type = 'INVOICE' AND p.status = 'SUCCESS' AND p.currency = ${currency}
          AND r.status = 'SUCCEEDED' AND r."completedAt" >= ${first.instant.gte} AND r."completedAt" < ${last.instant.lt}
        UNION ALL
        SELECT e."incurredOn", 0, e.amount
        FROM "Expense" e
        WHERE e."businessId" = ${businessId} AND e."voidedAt" IS NULL AND e.currency = ${currency}
          AND e."incurredOn" >= ${first.calendar.gte} AND e."incurredOn" < ${last.calendar.lt}
      )
      SELECT to_char(day, 'YYYY-MM') AS month, SUM("in")::numeric(40, 0)::text AS "moneyIn", SUM("out")::numeric(40, 0)::text AS "moneyOut"
      FROM flow GROUP BY 1
    `;
    // Months when nothing happened are still on the chart.
    const months: { month: string; moneyIn: string; moneyOut: string }[] = [];
    for (const at = new Date(`${from}-01`); at <= last.calendar.gte; at.setUTCMonth(at.getUTCMonth() + 1)) {
      const month = dateOnly(at).slice(0, 7);
      months.push(rows.find((row) => row.month === month) ?? { month, moneyIn: "0", moneyOut: "0" });
    }
    return months;
  }, { isolationLevel: "RepeatableRead" });
}

/** What each client has paid in each year, less what was sent back to them. The page checks who may see it. */
export const getPaidByClient = (businessId: string, currency: string) =>
  prisma.$queryRaw<{ clientId: string; year: number; amount: string }[]>`
    WITH paid AS (
      SELECT i."clientId", p."paidAt" AS at, p.amount
      FROM "Payment" p JOIN "Invoice" i ON i.id = p."invoiceId"
      WHERE i."businessId" = ${businessId} AND i.type = 'INVOICE' AND p.status = 'SUCCESS' AND p.currency = ${currency}
        AND p."paidAt" IS NOT NULL
      UNION ALL
      SELECT i."clientId", r."completedAt", -r.amount
      FROM "PaymentRefund" r JOIN "Payment" p ON p.id = r."paymentId" JOIN "Invoice" i ON i.id = p."invoiceId"
      WHERE i."businessId" = ${businessId} AND i.type = 'INVOICE' AND p.status = 'SUCCESS' AND p.currency = ${currency}
        AND r.status = 'SUCCEEDED' AND r."completedAt" IS NOT NULL
    )
    SELECT "clientId", EXTRACT(YEAR FROM at + interval '1 hour')::int AS year, SUM(amount)::numeric(40, 0)::text AS amount
    FROM paid GROUP BY 1, 2
  `;

/** What was spent in a month, by category, most first. Categories are typed by hand, so capitals don't matter. */
export async function getSpending(businessId: string, userId: string, month: string, currency: string) {
  return prisma.$transaction(async (tx) => {
    if (!await authorizedWorkspace(tx, businessId, userId)) return null;
    const { calendar } = monthBounds(month);
    return tx.$queryRaw<{ category: string; amount: string }[]>`
      SELECT MIN(TRIM(category)) AS category, SUM(amount)::numeric(40, 0)::text AS amount
      FROM "Expense"
      WHERE "businessId" = ${businessId} AND "voidedAt" IS NULL AND currency = ${currency}
        AND "incurredOn" >= ${calendar.gte} AND "incurredOn" < ${calendar.lt}
      GROUP BY LOWER(TRIM(category)) ORDER BY SUM(amount) DESC, 1
    `;
  }, { isolationLevel: "RepeatableRead" });
}

function csvCell(value: string) {
  // Quoting alone does not prevent spreadsheet formula execution in user-entered fields.
  const safe = /^[\s\u0000-\u001f]*[=+\-@]|^[\t\r\n]/u.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export async function exportFinancialMonth(businessId: string, userId: string, month: string) {
  return prisma.$transaction(async (tx) => {
    if (!await authorizedWorkspace(tx, businessId, userId)) return null;
    const where = cashFilters(businessId, month);
    const payments = await tx.payment.findMany({ where: where.payments, select: {
      id: true, paidAt: true, amount: true, currency: true, invoice: { select: { number: true } },
    } });
    const expenses = await tx.expense.findMany({ where: where.expenses, select: {
      id: true, incurredOn: true, amount: true, currency: true, vendor: true, category: true, notes: true,
      invoice: { select: { number: true } },
    } });
    const refunds = await tx.paymentRefund.findMany({ where: where.refunds, select: {
      id: true, completedAt: true, amount: true,
      payment: { select: { currency: true, invoice: { select: { number: true } } } },
    } });
    const rows = [
      ...payments.flatMap(row => row.paidAt ? [[localDate(row.paidAt), "PAYMENT", row.currency, row.amount.toString(), row.invoice.number, "", "", "", row.id]] : []),
      ...expenses.map(row => [dateOnly(row.incurredOn), "EXPENSE", row.currency, row.amount.toString(), row.invoice?.number ?? "", row.vendor, row.category, row.notes ?? "", row.id]),
      ...refunds.flatMap(row => row.completedAt ? [[localDate(row.completedAt), "REFUND", row.payment.currency, row.amount.toString(), row.payment.invoice.number, "", "", "", row.id]] : []),
    ].sort((a, b) => a[0].localeCompare(b[0]) || a[8].localeCompare(b[8]));
    return [["date", "type", "currency", "amount_minor", "invoice_number", "vendor", "category", "notes", "record_id"], ...rows]
      .map(row => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
  }, { isolationLevel: "RepeatableRead", timeout: 15_000 });
}

type ActivityCursor = z.infer<typeof financialActivityCursorSchema>;
type ActivityQuery = Omit<z.infer<typeof financialActivityQuerySchema>, "cursor"> & { cursor?: ActivityCursor };
type FinancialActivity = ActivityCursor & {
  amount: string;
  currency: string;
  invoiceId: string | null;
  invoiceNumber: string | null;
  vendor: string | null;
  category: string | null;
  clientName: string | null;
};

export async function listFinancialActivity(businessId: string, userId: string, query: ActivityQuery) {
  return prisma.$transaction(async (tx) => {
    if (!await authorizedWorkspace(tx, businessId, userId)) return null;
    const { calendar, instant } = monthBounds(query.month);
    const limit = query.limit ?? 25;
    const cursor = query.cursor;
    // Group each source by its Lagos calendar date for consistent pagination.
    const rows = await tx.$queryRaw<FinancialActivity[]>`
      WITH activity AS (
        SELECT (p."paidAt" + interval '1 hour')::date AS day, 'PAYMENT'::text AS type,
          p.id, p.amount, p.currency, i.id AS "invoiceId", i.number AS "invoiceNumber",
          NULL::text AS vendor, NULL::text AS category, c.name AS "clientName"
        FROM "Payment" p JOIN "Invoice" i ON i.id = p."invoiceId"
        JOIN "Client" c ON c.id = i."clientId"
        WHERE i."businessId" = ${businessId} AND i.type = 'INVOICE' AND p.status = 'SUCCESS'
          AND p."paidAt" >= ${instant.gte} AND p."paidAt" < ${instant.lt}
        UNION ALL
        SELECT (r."completedAt" + interval '1 hour')::date, 'REFUND', r.id, r.amount,
          p.currency, i.id, i.number, NULL, NULL, c.name
        FROM "PaymentRefund" r JOIN "Payment" p ON p.id = r."paymentId"
        JOIN "Invoice" i ON i.id = p."invoiceId"
        JOIN "Client" c ON c.id = i."clientId"
        WHERE i."businessId" = ${businessId} AND i.type = 'INVOICE' AND p.status = 'SUCCESS'
          AND r.status = 'SUCCEEDED' AND r."completedAt" >= ${instant.gte} AND r."completedAt" < ${instant.lt}
        UNION ALL
        SELECT e."incurredOn", 'EXPENSE', e.id, e.amount, e.currency, i.id, i.number, e.vendor, e.category, NULL
        FROM "Expense" e LEFT JOIN "Invoice" i ON i.id = e."invoiceId" AND i."businessId" = e."businessId"
        WHERE e."businessId" = ${businessId} AND e."voidedAt" IS NULL
          AND e."incurredOn" >= ${calendar.gte} AND e."incurredOn" < ${calendar.lt}
      )
      SELECT to_char(day, 'YYYY-MM-DD') AS date, type, id, amount::text, currency,
        "invoiceId", "invoiceNumber", vendor, category, "clientName"
      FROM activity
      WHERE TRUE
        ${query.type ? Prisma.sql`AND type = ${query.type}` : Prisma.empty}
        ${query.currency ? Prisma.sql`AND currency = ${query.currency}` : Prisma.empty}
        ${cursor ? Prisma.sql`AND (day, type, id) < (${cursor.date}::date, ${cursor.type}, ${cursor.id})` : Prisma.empty}
      ORDER BY day DESC, type DESC, id DESC
      LIMIT ${limit + 1}
    `;
    const activity = rows.slice(0, limit);
    const last = rows.length > limit ? activity.at(-1) : undefined;
    const nextCursor = last
      ? Buffer.from(JSON.stringify({ date: last.date, type: last.type, id: last.id })).toString("base64url")
      : null;
    return { month: query.month, timeZone: "Africa/Lagos", activity, nextCursor };
  }, { isolationLevel: "RepeatableRead" });
}
