import "server-only";
import { openOwner } from "@/lib/close-account";
import { nextDocumentNumber } from "@/lib/invoice-number";
import { prisma } from "@/lib/prisma";
import { publishInvoiceInTransaction } from "@/lib/invoice-sharing";

export function nextMonthlyDate(date: Date, anchorDay: number) {
  const nextMonth = date.getUTCMonth() + 1;
  const monthEnd = new Date(Date.UTC(date.getUTCFullYear(), nextMonth + 1, 0)).getUTCDate();
  return new Date(Date.UTC(date.getUTCFullYear(), nextMonth, Math.min(anchorDay, monthEnd)));
}

export function lagosToday(now: Date) {
  // A date-only value for Nigeria's UTC+1 calendar, independent of server timezone.
  const lagos = new Date(now.getTime() + 60 * 60_000);
  return new Date(Date.UTC(lagos.getUTCFullYear(), lagos.getUTCMonth(), lagos.getUTCDate()));
}

export async function generateRecurringInvoices(now: Date) {
  const today = lagosToday(now);
  const due = await prisma.recurringInvoice.findMany({
    where: { paused: false, endedAt: null, nextIssueDate: { lte: today }, template: { business: openOwner } },
    orderBy: { nextIssueDate: "asc" },
    take: 25,
    select: { id: true },
  });
  let generated = 0;
  let failed = 0;

  for (const { id } of due) {
    try {
      const created = await prisma.$transaction(async (tx) => {
        // Skip a series another worker is currently processing.
        const [locked] = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM "RecurringInvoice" WHERE id = ${id} FOR UPDATE SKIP LOCKED
        `;
        if (!locked) return false;
        const series = await tx.recurringInvoice.findUniqueOrThrow({ where: { id } });
        if (series.paused || series.endedAt || series.nextIssueDate > today) return false;

        await tx.$queryRaw`SELECT id FROM "Invoice" WHERE id = ${series.templateId} FOR UPDATE`;
        const template = await tx.invoice.findUniqueOrThrow({
          where: { id: series.templateId },
          include: { items: true, installments: true, client: { select: { email: true } } },
        });
        if (template.type !== "INVOICE" || template.status !== "DRAFT" || !template.client.email || !template.items.length) {
          throw new Error("The recurring template needs a draft invoice and client email");
        }

        const date = series.nextIssueDate;
        const shift = date.getTime() - template.issueDate.getTime();
        const occurrence = await tx.invoice.create({
          data: {
            businessId: series.businessId, clientId: template.clientId, number: await nextDocumentNumber(tx, "INVOICE"),
            recurringId: series.id, recurringDate: date, issueDate: date,
            dueDate: template.dueDate ? new Date(template.dueDate.getTime() + shift) : null,
            subtotal: template.subtotal, vatAmount: template.vatAmount, whtAmount: template.whtAmount,
            discount: template.discount, total: template.total, balance: template.total, currency: template.currency,
            message: template.message, terms: template.terms, notes: template.notes,
            ...(template.style ? { style: template.style } : {}),
            receiptChannels: template.receiptChannels, notifyOnFirstView: template.notifyOnFirstView,
            reminderDaysBefore: template.reminderDaysBefore,
            items: { createMany: { data: template.items.map(({ itemId, position, description, qty, unitPrice, taxPct, lineTotal }) => ({
              itemId, position, description, qty, unitPrice, taxPct, lineTotal,
            })) } },
            installments: { createMany: { data: template.installments.map(({ position, title, amount, dueDate, requiresRelease }) => ({
              position, title, amount, dueDate: dueDate ? new Date(dueDate.getTime() + shift) : null, requiresRelease,
            })) } },
            events: { create: { type: "CREATED" } },
          },
          select: { id: true, number: true },
        });

        const published = await publishInvoiceInTransaction(tx, occurrence.id);
        if (!("publicPath" in published) || !published.publicPath) throw new Error("Recurring invoice could not be published");
        await tx.notification.create({
          data: {
            businessId: series.businessId, invoiceId: occurrence.id, channel: "EMAIL",
            recipient: template.client.email, event: "recurring_invoice", nextAttemptAt: now, deduplicationKey: `recurring:${occurrence.id}`,
            payload: { number: occurrence.number, publicPath: published.publicPath },
          },
        });
        await tx.recurringInvoice.update({ where: { id }, data: { nextIssueDate: nextMonthlyDate(date, series.anchorDay) } });
        return true;
      });
      if (created) generated++;
    } catch {
      failed++;
      console.error("Recurring invoice generation failed", id);
    }
  }

  return { generated, failed };
}
