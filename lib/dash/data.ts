import "server-only";
import type { InvoiceEventType, Prisma } from "@prisma/client";
import { currentFinancialMonth, getFinancialOverview, getMonthlyFlow, getPaidByClient, getSpending } from "@/lib/financial-overview";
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

/** What is still owed on an invoice, cut up by when it's due. A part that still has to be released has no date yet. */
function dues(invoice: { dueDate: Date | null; balance: bigint; installments: Part[] }) {
  const left = invoice.installments.filter((part) => partLeft(part) > 0n);
  if (!left.some(({ dueDate }) => dueDate)) return [{ due: invoice.dueDate, amount: invoice.balance }];
  return left.map((part) => ({ due: part.requiresRelease && !part.releasedAt ? null : part.dueDate, amount: partLeft(part) }));
}

/** Who owes the business, most first, and how much of it is late, due in the next 7 days or due later. */
function sumOwed(open: { dueDate: Date | null; balance: bigint; installments: Part[]; client: { id: string; name: string } }[]) {
  const soonEnds = lagosToday(new Date()).getTime() + 7 * day;
  const clients = new Map<string, { id: string; name: string; amount: bigint; late: bigint; days: number; due: Date | null }>();
  const owed = { total: 0n, late: 0n, soon: 0n, later: 0n };
  for (const invoice of open) {
    const { id, name } = invoice.client;
    const client = clients.get(id) ?? { id, name, amount: 0n, late: 0n, days: 0, due: null };
    clients.set(id, client);
    for (const { due, amount } of dues(invoice)) {
      const days = daysLate(due);
      owed.total += amount;
      client.amount += amount;
      if (days) {
        owed.late += amount;
        client.late += amount;
        client.days = Math.max(client.days, days);
      } else if (due && due.getTime() <= soonEnds) owed.soon += amount;
      else owed.later += amount;
      if (due && (!client.due || due < client.due)) client.due = due;
    }
  }
  return { ...owed, clients: [...clients.values()].sort((one, other) => (one.amount < other.amount ? 1 : one.amount > other.amount ? -1 : 0)) };
}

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
      paidAt: true,
      client: { select: { name: true } },
      installments: installmentProgress,
      _count: { select: { paymentAccounts: { where: waitingTransfer }, events: { where: { type: "QUOTE_ACCEPTED" } } } },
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
      paidAt: row.paidAt?.toISOString() ?? null,
      balance: row.balance.toString(),
      opened: Boolean(row.firstViewedAt),
      transfers: _count.paymentAccounts,
      accepted: _count.events > 0,
    };
  });
}
export type DocumentRow = Awaited<ReturnType<typeof listDocuments>>[number];

/** The newest invoice made from each quote. The quote is noted when the invoice is created. */
async function invoicesFromQuotes(businessId: string, quoteId?: string) {
  const made = await prisma.invoiceEvent.findMany({
    where: {
      type: "CREATED",
      invoice: { businessId, type: "INVOICE", status: { not: "VOID" } },
      metaJson: quoteId ? { path: ["quoteId"], equals: quoteId } : { path: ["quoteId"], string_starts_with: "" },
    },
    orderBy: { createdAt: "asc" },
    select: { metaJson: true, invoice: { select: { id: true, number: true } } },
  });
  return new Map(made.map(({ metaJson, invoice }) => [(metaJson as { quoteId: string }).quoteId, invoice]));
}

/** Where a quote is: what the client said comes first, then whether the price still stands. */
const quoteState = (quote: { status: string; accepted: boolean; dueDate: Date | string | null }, invoiced: boolean) =>
  quote.status !== "SENT"
    ? quote.status
    : invoiced
      ? "INVOICED"
      : quote.accepted
        ? "ACCEPTED"
        : quote.dueDate && new Date(quote.dueDate) < lagosToday(new Date())
          ? "ENDED"
          : "SENT";

export async function listQuotes(businessId: string) {
  const [rows, made] = await Promise.all([listDocuments(businessId, "QUOTE"), invoicesFromQuotes(businessId)]);
  return rows.map((row) => ({ ...row, status: quoteState({ ...row, dueDate: row.due }, made.has(row.id)) }));
}

/** Quotes a client said yes to that have no invoice yet. */
async function agreedQuotes(businessId: string) {
  const [quotes, made] = await Promise.all([
    prisma.invoice.findMany({
      where: { businessId, type: "QUOTE", status: "SENT", events: { some: { type: "QUOTE_ACCEPTED" } } },
      orderBy: { createdAt: "desc" },
      select: { id: true, total: true, currency: true, client: { select: { name: true } } },
    }),
    invoicesFromQuotes(businessId),
  ]);
  return quotes.filter(({ id }) => !made.has(id));
}

const lagosDay = (date: Date) => lagosToday(date).getTime() / day;

/** The figures above the invoice list: what is still owed, and how soon clients pay once an invoice is sent. */
export async function getInvoiceFigures(businessId: string, currency: string) {
  const [open, paid] = await Promise.all([
    prisma.invoice.findMany({
      where: { businessId, currency, ...owed },
      select: { dueDate: true, balance: true, client: { select: { id: true, name: true } }, installments: installmentProgress },
    }),
    prisma.invoice.findMany({
      where: { businessId, currency, type: "INVOICE", status: "PAID", sentAt: { not: null }, paidAt: { not: null } },
      select: { sentAt: true, paidAt: true, dueDate: true, installments: { orderBy: { position: "desc" }, take: 1, select: { dueDate: true } } },
    }),
  ]);
  const { total, late, soon, later } = sumOwed(open);
  const speed = { paid: paid.length, days: 0, onTime: 0, week: 0, longer: 0 };
  for (const { sentAt, paidAt, dueDate, installments } of paid) {
    const paidOn = lagosDay(paidAt!);
    // Money can be recorded with a date from before the invoice was sent.
    speed.days += Math.max(0, paidOn - lagosDay(sentAt!));
    const due = installments[0]?.dueDate ?? dueDate;
    if (!due) continue;
    const over = paidOn - due.getTime() / day;
    speed[over <= 0 ? "onTime" : over <= 7 ? "week" : "longer"] += 1;
  }
  return { owed: { total, late, soon, later }, speed: { ...speed, days: paid.length ? Math.round(speed.days / paid.length) : 0 } };
}

/** Every client with what they owe. `withMoney` adds what they have paid and how soon, which only owners and admins see. */
export async function getClients(businessId: string, currency: string, withMoney: boolean) {
  const [clients, open, paid, settled] = await Promise.all([
    prisma.client.findMany({
      where: { businessId },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      include: { invoices: { where: { type: "INVOICE", status: { in: ["SENT", "PART_PAID", "PAID"] } }, take: 1, select: { id: true } } },
    }),
    prisma.invoice.findMany({
      where: { businessId, currency, ...owed },
      select: { dueDate: true, balance: true, client: { select: { id: true, name: true } }, installments: installmentProgress },
    }),
    withMoney ? getPaidByClient(businessId, currency) : [],
    withMoney
      ? prisma.invoice.findMany({
          where: { businessId, currency, type: "INVOICE", status: "PAID", sentAt: { not: null }, paidAt: { not: null } },
          select: { clientId: true, sentAt: true, paidAt: true },
        })
      : [],
  ]);
  const { total, clients: debtors } = sumOwed(open);
  const debts = new Map(debtors.map((debtor) => [debtor.id, debtor]));
  const thisYear = Number(currentFinancialMonth().slice(0, 4));
  return {
    owed: total,
    clients: clients.map(({ invoices, ...client }) => {
      const debt = debts.get(client.id);
      const years = paid.filter(({ clientId }) => clientId === client.id);
      const add = (counts: (year: number) => boolean) => years.reduce((sum, { year, amount }) => (counts(year) ? sum + BigInt(amount) : sum), 0n);
      const waits = settled.filter(({ clientId }) => clientId === client.id).map(({ sentAt, paidAt }) => Math.max(0, lagosDay(paidAt!) - lagosDay(sentAt!)));
      return {
        ...client,
        billed: invoices.length > 0,
        owes: debt?.amount ?? 0n,
        late: debt?.days ?? 0,
        due: debt?.due ?? null,
        paid: { this: add((year) => year === thisYear), last: add((year) => year === thisYear - 1), all: add(() => true) },
        /** Days from sending an invoice to the last of its money, on average. */
        days: waits.length ? Math.round(waits.reduce((sum, wait) => sum + wait, 0) / waits.length) : null,
      };
    }),
  };
}
export type ClientRow = Awaited<ReturnType<typeof getClients>>["clients"][number];

const paymentIn = (meta: Prisma.JsonValue) =>
  meta && typeof meta === "object" && !Array.isArray(meta) && typeof meta.paymentId === "string" ? meta.paymentId : undefined;

/** These events hold their own amount. The others point to a payment. */
const namesAmount: InvoiceEventType[] = ["TRANSFER_REPORTED", "TRANSFER_NOT_FOUND", "REFUNDED"];

/** The amount a client said they sent. */
const reportedIn = (meta: Prisma.JsonValue) =>
  meta && typeof meta === "object" && !Array.isArray(meta) && typeof meta.amount === "string" ? BigInt(meta.amount) : undefined;

/** The amount behind each payment event. */
async function paidAmounts(events: { metaJson: Prisma.JsonValue }[]) {
  const ids = events.flatMap(({ metaJson }) => paymentIn(metaJson) ?? []);
  const payments = ids.length ? await prisma.payment.findMany({ where: { id: { in: ids } }, select: { id: true, amount: true } }) : [];
  return new Map(payments.map(({ id, amount }) => [id, amount]));
}

/** The invoices with something left to pay, and the transfers on them that need an answer. */
const openInvoices = (businessId: string) =>
  prisma.invoice.findMany({
    where: { businessId, ...owed },
    select: {
      id: true,
      dueDate: true,
      balance: true,
      currency: true,
      client: { select: { id: true, name: true } },
      installments: installmentProgress,
      paymentAccounts: { where: waitingTransfer, orderBy: { createdAt: "desc" }, select: { id: true, expectedAmount: true, checkoutState: true } },
    },
  });

/** The newest drafts. Home shows three. */
const unfinished = (businessId: string) =>
  prisma.invoice.findMany({
    where: { businessId, status: "DRAFT", recurringTemplate: { is: null } },
    orderBy: { createdAt: "desc" },
    take: 3,
    select: { id: true, type: true, total: true, currency: true, client: { select: { name: true } } },
  });

/** What needs an answer first: transfers to check, then what is late. */
function needing(open: Awaited<ReturnType<typeof openInvoices>>) {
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
  return { transfers, late };
}

/** The number beside Home. It counts the same things that Home lists. */
export async function countNeeds(businessId: string) {
  const [open, drafts, agreed] = await Promise.all([openInvoices(businessId), unfinished(businessId), agreedQuotes(businessId)]);
  const { transfers, late } = needing(open);
  return transfers.length + agreed.length + late.length + drafts.length;
}

export async function getHome(businessId: string, userId: string, month: string, currency: string) {
  const [overview, flow, spending, open, drafts, agreed, reminders, monthly, events] = await Promise.all([
    getFinancialOverview(businessId, userId, month),
    // From the start of last year, so the chart can show it without asking again.
    getMonthlyFlow(businessId, userId, `${Number(month.slice(0, 4)) - 1}-01`, month, currency),
    getSpending(businessId, userId, month, currency),
    openInvoices(businessId),
    unfinished(businessId),
    agreedQuotes(businessId),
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
  const { transfers, late } = needing(open);
  return {
    overview,
    flow: flow ?? [],
    spending: spending ?? [],
    owed: sumOwed(open.filter((invoice) => invoice.currency === currency)),
    transfers,
    late,
    agreed,
    drafts,
    reminders,
    monthly,
    events: events.map(({ metaJson, ...event }) => ({ ...event, amount: namesAmount.includes(event.type) ? reportedIn(metaJson) : paid.get(paymentIn(metaJson) ?? "") })),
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
      client: { select: { id: true, name: true, email: true, whatsappNumber: true } },
      notifications: { where: { event: "invoice_sent" }, select: { id: true, recipient: true, status: true, sentAt: true, payload: true } },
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
          refunds: { where: { status: "SUCCEEDED" }, orderBy: { completedAt: "asc" }, select: { id: true, amount: true, completedAt: true, reason: true } },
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

  const acceptedAt = invoice.events.find(({ type }) => type === "QUOTE_ACCEPTED")?.createdAt ?? null;
  const made = invoice.type === "QUOTE" ? ((await invoicesFromQuotes(businessId, id)).get(id) ?? null) : null;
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
    /** When the client said yes to a quote. */
    acceptedAt,
    /** The invoice made from this quote. */
    made,
    state: invoice.type === "QUOTE" ? quoteState({ ...invoice, accepted: Boolean(acceptedAt) }, Boolean(made)) : invoice.status,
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
      refunds: refunds.map(({ amount: back, ...refund }) => ({ ...refund, amount: back.toString() })),
      receiptPath: receipt ? `/invoice/${invoice.publicToken}/receipts/${receipt.id}` : null,
    })),
    transfers,
    reminders: invoice.reminders,
    events: invoice.events.map(({ metaJson, ...event }) => ({
      ...event,
      amount: (namesAmount.includes(event.type) ? reportedIn(metaJson) : invoice.payments.find(({ id }) => id === paymentIn(metaJson))?.amount)?.toString(),
    })),
    edits: invoice.messageEdits,
    /** The times the link was emailed to the client from here. */
    mails: invoice.notifications.map(({ payload, sentAt, ...mail }) => ({ ...mail, at: sentAt ?? new Date((payload as { askedAt: string }).askedAt) })),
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

/** How much each saved item has brought in on the invoices that were sent. */
export const getItemSales = (businessId: string, currency: string) =>
  prisma.$queryRaw<{ itemId: string; invoices: number; billed: string }[]>`
    SELECT l."itemId", COUNT(DISTINCT l."invoiceId")::int AS invoices, SUM(l."lineTotal")::numeric(40, 0)::text AS billed
    FROM "InvoiceItem" l JOIN "Invoice" i ON i.id = l."invoiceId"
    WHERE i."businessId" = ${businessId} AND i.type = 'INVOICE' AND i.status IN ('SENT', 'PART_PAID', 'PAID') AND i.currency = ${currency} AND l."itemId" IS NOT NULL
    GROUP BY 1
  `;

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
