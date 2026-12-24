import "server-only";
import type { Prisma } from "@prisma/client";
import { getFinancialOverview } from "@/lib/financial-overview";
import { invoiceDetails, serializeInvoice } from "@/lib/invoices";
import { findRecordedMatch } from "@/lib/payments";
import { prisma } from "@/lib/prisma";
import { lagosToday } from "@/lib/recurring-invoices";

const waitingTransfer = { provider: "DIRECT_BANK", checkoutState: { in: ["REPORTED", "REVIEW"] } } satisfies Prisma.PaymentAccountWhereInput;
const owed = { type: "INVOICE", status: { in: ["SENT", "PART_PAID"] }, balance: { gt: 0n } } satisfies Prisma.InvoiceWhereInput;
const day = 86_400_000;

const installmentProgress = {
  orderBy: { position: "asc" },
  select: { id: true, title: true, amount: true, dueDate: true, requiresRelease: true, releasedAt: true, allocations: { select: { amount: true } } },
} satisfies Prisma.Invoice$installmentsArgs;

type Part = Prisma.InvoiceInstallmentGetPayload<typeof installmentProgress>;
const partLeft = (part: Part) => part.amount - part.allocations.reduce((sum, { amount }) => sum + amount, 0n);

/** The date the next money is expected. A part that still has to be released isn't due yet. */
function nextDue(invoice: { dueDate: Date | null; installments: Part[] }) {
  const left = invoice.installments.filter((part) => partLeft(part) > 0n);
  if (!left.some(({ dueDate }) => dueDate)) return invoice.dueDate;
  return left.find(({ dueDate, requiresRelease, releasedAt }) => dueDate && (!requiresRelease || releasedAt))?.dueDate ?? null;
}

const daysLate = (due: Date | null) => (due ? Math.max(0, Math.round((lagosToday(new Date()).getTime() - due.getTime()) / day)) : 0);

/** Invoices or quotes for the list. Copies used for monthly invoices and discarded drafts are left out. */
export async function listDocuments(businessId: string, type: "INVOICE" | "QUOTE") {
  const rows = await prisma.invoice.findMany({
    where: { businessId, type, recurringTemplate: { is: null }, NOT: { status: "VOID", sentAt: null } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      number: true,
      status: true,
      issueDate: true,
      dueDate: true,
      total: true,
      amountPaid: true,
      balance: true,
      currency: true,
      firstViewedAt: true,
      client: { select: { name: true } },
      installments: installmentProgress,
      _count: { select: { paymentAccounts: { where: waitingTransfer } } },
    },
  });
  return rows.map(({ client, installments, _count, ...row }) => {
    const open = row.status === "SENT" || row.status === "PART_PAID";
    const due = open ? nextDue({ dueDate: row.dueDate, installments }) : row.dueDate;
    return {
      id: row.id,
      number: row.number,
      status: row.status as string,
      client: client.name,
      currency: row.currency,
      date: row.issueDate.toISOString(),
      due: due?.toISOString() ?? null,
      late: open && type === "INVOICE" ? daysLate(due) : 0,
      total: row.total.toString(),
      paid: row.amountPaid.toString(),
      balance: row.balance.toString(),
      opened: Boolean(row.firstViewedAt),
      transfers: _count.paymentAccounts,
    };
  });
}
export type DocumentRow = Awaited<ReturnType<typeof listDocuments>>[number];

const paymentIn = (meta: Prisma.JsonValue) =>
  meta && typeof meta === "object" && !Array.isArray(meta) && typeof meta.paymentId === "string" ? meta.paymentId : undefined;

/** The amount behind each payment event. */
async function paidAmounts(events: { metaJson: Prisma.JsonValue }[]) {
  const ids = events.flatMap(({ metaJson }) => paymentIn(metaJson) ?? []);
  const payments = ids.length ? await prisma.payment.findMany({ where: { id: { in: ids } }, select: { id: true, amount: true } }) : [];
  return new Map(payments.map(({ id, amount }) => [id, amount]));
}

export async function getHome(businessId: string, userId: string, month: string) {
  const [overview, open, drafts, reminders, monthly, events] = await Promise.all([
    getFinancialOverview(businessId, userId, month),
    prisma.invoice.findMany({
      where: { businessId, ...owed },
      select: {
        id: true,
        dueDate: true,
        balance: true,
        currency: true,
        client: { select: { name: true } },
        installments: installmentProgress,
        paymentAccounts: { where: waitingTransfer, orderBy: { createdAt: "desc" }, select: { id: true, expectedAmount: true, checkoutState: true } },
      },
    }),
    prisma.invoice.findMany({
      where: { businessId, status: "DRAFT", recurringTemplate: { is: null } },
      orderBy: { createdAt: "desc" },
      take: 3,
      select: { id: true, type: true, total: true, currency: true, client: { select: { name: true } } },
    }),
    prisma.reminder.findMany({
      where: { status: "PENDING", scheduledAt: { gt: new Date() }, invoice: { businessId, ...owed } },
      orderBy: { scheduledAt: "asc" },
      take: 4,
      select: {
        id: true,
        scheduledAt: true,
        installment: { select: { title: true } },
        invoice: { select: { id: true, number: true, client: { select: { name: true } } } },
      },
    }),
    prisma.recurringInvoice.findMany({
      where: { businessId, paused: false, endedAt: null },
      orderBy: { nextIssueDate: "asc" },
      take: 4,
      select: { id: true, nextIssueDate: true, template: { select: { total: true, currency: true, client: { select: { name: true } } } } },
    }),
    prisma.invoiceEvent.findMany({
      where: { invoice: { businessId }, type: { not: "CREATED" } },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: {
        id: true,
        type: true,
        createdAt: true,
        metaJson: true,
        invoice: { select: { id: true, type: true, number: true, currency: true, client: { select: { name: true } } } },
      },
    }),
  ]);

  const paid = await paidAmounts(events);
  const transfers = open.flatMap(({ id, client, currency, paymentAccounts }) =>
    paymentAccounts.map((transfer) => ({
      id: transfer.id,
      invoiceId: id,
      client: client.name,
      currency,
      amount: transfer.expectedAmount,
      held: transfer.checkoutState === "REVIEW",
    })),
  );
  const late = open
    .flatMap((invoice) => {
      const due = nextDue(invoice);
      const days = daysLate(due);
      if (!due || !days || invoice.paymentAccounts.length) return [];
      const part = invoice.installments.find((installment) => installment.dueDate && partLeft(installment) > 0n);
      return [{ id: invoice.id, client: invoice.client.name, currency: invoice.currency, amount: part ? partLeft(part) : invoice.balance, due, days }];
    })
    .sort((one, other) => other.days - one.days);
  return {
    overview,
    transfers,
    late,
    drafts,
    reminders,
    monthly,
    events: events.map(({ metaJson, ...event }) => ({ ...event, amount: paid.get(paymentIn(metaJson) ?? "") })),
  };
}

/** Everything the page of one invoice or quote shows. */
export async function getDocument(businessId: string, id: string) {
  const invoice = await prisma.invoice.findFirst({
    where: { id, businessId },
    select: {
      ...invoiceDetails,
      publicToken: true,
      sentAt: true,
      clientSnapshot: true,
      business: { select: { ...invoiceDetails.business.select, name: true } },
      client: { select: { id: true, name: true, email: true } },
      recurringTemplate: { select: { id: true } },
      recurringId: true,
      payments: {
        orderBy: [{ paidAt: "desc" }, { id: "desc" }],
        select: {
          id: true,
          amount: true,
          method: true,
          status: true,
          paidAt: true,
          confirmedBy: true,
          receipt: { select: { id: true } },
          refunds: { where: { status: "SUCCEEDED" }, select: { amount: true } },
        },
      },
      paymentAccounts: {
        where: { provider: "DIRECT_BANK", checkoutState: { in: ["READY", "REPORTED", "REVIEW"] } },
        orderBy: { createdAt: "desc" },
        select: { id: true, createdAt: true, bankName: true, accountNumber: true, providerRef: true, checkoutState: true, expectedAmount: true },
      },
      reminders: {
        orderBy: { scheduledAt: "asc" },
        select: { id: true, scheduledAt: true, sentAt: true, status: true, installment: { select: { title: true } } },
      },
      events: { orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { id: true, type: true, createdAt: true, metaJson: true } },
      messageEdits: { orderBy: { revision: "desc" }, select: { revision: true, previousMessage: true, editedAt: true, editedBy: { select: { name: true } } } },
      expenses: { where: { voidedAt: null }, orderBy: { incurredOn: "desc" }, select: { id: true, vendor: true, amount: true, incurredOn: true } },
    },
  });
  if (!invoice) return null;

  const progress = await prisma.invoiceInstallment.findMany({ where: { invoiceId: id }, ...installmentProgress });
  const open = invoice.status === "SENT" || invoice.status === "PART_PAID";
  const due = nextDue({ dueDate: invoice.dueDate, installments: progress });
  const transfers = await Promise.all(
    invoice.paymentAccounts.map(async (transfer) => {
      const recorded = transfer.checkoutState === "REVIEW" ? await findRecordedMatch(prisma, { ...transfer, invoiceId: id }) : null;
      return {
        reference: transfer.providerRef,
        state: transfer.checkoutState as "READY" | "REPORTED" | "REVIEW",
        amount: transfer.expectedAmount.toString(),
        bank: [transfer.bankName, transfer.accountNumber].filter(Boolean).join(", "),
        recordedPaidAt: recorded?.paidAt?.toISOString() ?? null,
      };
    }),
  );
  const issuedEmail =
    invoice.clientSnapshot &&
    typeof invoice.clientSnapshot === "object" &&
    !Array.isArray(invoice.clientSnapshot) &&
    typeof invoice.clientSnapshot.email === "string"
      ? invoice.clientSnapshot.email
      : null;

  return {
    details: serializeInvoice(invoice),
    client: invoice.client,
    /** Where reminders and receipts go. It's fixed when the invoice is shared. */
    email: invoice.sentAt ? issuedEmail : invoice.client.email,
    path: `/invoice/${invoice.publicToken}`,
    sentAt: invoice.sentAt,
    template: Boolean(invoice.recurringTemplate),
    monthly: Boolean(invoice.recurringId),
    late: open && invoice.type === "INVOICE" ? daysLate(due) : 0,
    due,
    parts: progress.map((part) => ({
      id: part.id,
      title: part.title,
      amount: part.amount.toString(),
      left: partLeft(part).toString(),
      dueDate: part.dueDate,
      held: part.requiresRelease && !part.releasedAt,
      share: invoice.total ? Math.round((Number(part.amount) / Number(invoice.total)) * 10_000) / 100 : 0,
    })),
    payments: invoice.payments.map(({ amount, receipt, refunds, ...payment }) => ({
      ...payment,
      amount: amount.toString(),
      refunded: refunds.reduce((sum, refund) => sum + refund.amount, 0n).toString(),
      receiptPath: receipt ? `/invoice/${invoice.publicToken}/receipts/${receipt.id}` : null,
    })),
    transfers,
    reminders: invoice.reminders,
    events: invoice.events.map(({ metaJson, ...event }) => ({
      ...event,
      amount: invoice.payments.find(({ id }) => id === paymentIn(metaJson))?.amount.toString(),
    })),
    edits: invoice.messageEdits,
    expenses: invoice.expenses.map(({ amount, ...expense }) => ({ ...expense, amount: amount.toString() })),
  };
}
export type Document = NonNullable<Awaited<ReturnType<typeof getDocument>>>;

/** Clients and saved items, for writing an invoice. */
export async function getChoices(businessId: string) {
  const [clients, items] = await Promise.all([
    prisma.client.findMany({ where: { businessId }, orderBy: [{ name: "asc" }, { id: "asc" }], select: { id: true, name: true, email: true, address: true } }),
    prisma.item.findMany({ where: { businessId }, orderBy: [{ name: "asc" }, { id: "asc" }] }),
  ]);
  return {
    clients,
    items: items.map(({ id, name, description, unitPrice, taxPct }) => ({ id, name, description, unitPrice: unitPrice.toString(), taxPct: taxPct.toString() })),
  };
}

export async function listMonthly(businessId: string) {
  const [schedules, drafts] = await Promise.all([
    prisma.recurringInvoice.findMany({
      where: { businessId },
      orderBy: [{ endedAt: { sort: "desc", nulls: "first" } }, { nextIssueDate: "asc" }],
      select: {
        id: true,
        nextIssueDate: true,
        paused: true,
        endedAt: true,
        _count: { select: { occurrences: true } },
        template: {
          select: {
            id: true,
            total: true,
            currency: true,
            client: { select: { name: true } },
            items: { orderBy: { position: "asc" }, take: 1, select: { description: true } },
          },
        },
      },
    }),
    prisma.invoice.findMany({
      where: { businessId, type: "INVOICE", status: "DRAFT", recurringTemplate: { is: null } },
      orderBy: { createdAt: "desc" },
      select: { id: true, number: true, total: true, currency: true, client: { select: { name: true, email: true } } },
    }),
  ]);
  return {
    schedules: schedules.map(({ _count, template: { total, items, client, ...template }, ...schedule }) => ({
      ...schedule,
      sent: _count.occurrences,
      templateId: template.id,
      currency: template.currency,
      total: total.toString(),
      client: client.name,
      what: items[0]?.description ?? "",
    })),
    drafts: drafts.map(({ client, total, ...draft }) => ({ ...draft, total: total.toString(), client: client.name, email: client.email })),
  };
}
