import "server-only";
import { Prisma } from "@prisma/client";
import { invoiceDetails, serializeInvoice } from "@/lib/invoices";
import { prisma } from "@/lib/prisma";
import { plannedReminders } from "@/lib/reminder-schedule";
import { workspaceAccess } from "@/lib/workspaces";
import { issuedInvoiceSchema, type IssuedInvoice } from "@/validations/issued-invoices";

const sharedStatuses = ["SENT", "PART_PAID", "PAID"] as const;

export function publicInvoicePath(token: string) {
  return `/api/public/invoices/${token}`;
}

async function lockManagedInvoice(tx: Prisma.TransactionClient, workspaceId: string, invoiceId: string, userId: string) {
  // Draft replacement, publishing and message edits serialize on the same invoice row.
  const [locked] = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "Invoice" WHERE id = ${invoiceId} AND "businessId" = ${workspaceId} FOR UPDATE
  `;
  if (!locked) return false;

  const access = await tx.business.findFirst({
    where: { id: workspaceId, ...workspaceAccess(userId, "manage") },
    select: { id: true },
  });
  return Boolean(access);
}

export async function publishInvoice(workspaceId: string, invoiceId: string, userId: string) {
  return prisma.$transaction(async (tx) => {
    if (!await lockManagedInvoice(tx, workspaceId, invoiceId, userId)) {
      return { status: 404, message: "Invoice not found." } as const;
    }

    return publishInvoiceInTransaction(tx, invoiceId);
  });
}

export async function publishInvoiceInTransaction(tx: Prisma.TransactionClient, invoiceId: string) {
  const invoice = await tx.invoice.findUniqueOrThrow({
    where: { id: invoiceId },
    select: {
      ...invoiceDetails,
      publicToken: true,
      sentAt: true,
      issuedSnapshot: true,
      recurringTemplate: { select: { id: true } },
      business: { select: { ...invoiceDetails.business.select, name: true, address: true, taxId: true, bankTransferDetails: true } },
      client: { select: { name: true, address: true, email: true, whatsappNumber: true } },
    },
  });

  if (invoice.status !== "DRAFT") {
    if (invoice.status !== "VOID" && invoice.sentAt && issuedInvoiceSchema.safeParse(invoice.issuedSnapshot).success) {
      return { status: 200, invoiceId, sentAt: invoice.sentAt, publicPath: publicInvoicePath(invoice.publicToken) } as const;
    }
    return { status: 409, message: "Only drafts can be published." } as const;
  }

  if (invoice.recurringTemplate) return { status: 409, message: "A recurring template cannot be published directly." } as const;

  if (!invoice.items.length) return { status: 422, message: "Add at least one line item before publishing." } as const;

  const details = serializeInvoice(invoice);
  // Use an explicit public field list. Notes, customer contact data and workspace IDs stay private.
  const snapshot = issuedInvoiceSchema.parse({
    version: 1,
    number: details.number,
    type: details.type,
    issueDate: details.issueDate.toISOString().slice(0, 10),
    dueDate: details.dueDate?.toISOString().slice(0, 10) ?? null,
    currency: details.currency,
    seller: { name: invoice.business.name, address: invoice.business.address, taxId: invoice.business.taxId },
    client: invoice.client,
    terms: details.terms,
    subtotal: details.subtotal,
    discount: details.discount,
    vatAmount: details.vatAmount,
    whtAmount: details.whtAmount,
    total: details.total,
    style: details.effectiveStyle,
    items: details.items.map(({ position, description, qty, unitPrice, taxPct, lineTotal }) => ({
      position, description, quantity: qty, unitPrice, taxPct, lineTotal,
    })),
    installments: details.installments.map(({ position, title, amount, dueDate, requiresRelease }) => ({
      position, title, amount, dueDate: dueDate?.toISOString().slice(0, 10) ?? null, requiresRelease,
    })),
  } satisfies IssuedInvoice);

  const sentAt = new Date();
  await tx.invoice.update({
    where: { id: invoiceId },
    data: {
      status: "SENT",
      sentAt,
      issuedSnapshot: snapshot,
      bankTransferDetails: invoice.business.bankTransferDetails ?? Prisma.DbNull,
      sellerSnapshot: snapshot.seller,
      clientSnapshot: { ...snapshot.client, email: invoice.client.email, whatsappNumber: invoice.client.whatsappNumber },
      events: { create: { type: "SENT", createdAt: sentAt } },
    },
  });

  const recipient = invoice.client.email;
  if (invoice.type === "INVOICE" && recipient) {
    await tx.reminder.createMany({
      data: plannedReminders(invoice, sentAt).map((reminder) => ({ ...reminder, invoiceId, channel: "EMAIL", recipient })),
    });
  }

  return { status: 200, invoiceId, sentAt, publicPath: publicInvoicePath(invoice.publicToken) } as const;
}

export async function editInvoiceMessage(workspaceId: string, invoiceId: string, userId: string, message: string | null) {
  return prisma.$transaction(async (tx) => {
    if (!await lockManagedInvoice(tx, workspaceId, invoiceId, userId)) {
      return { status: 404, message: "Invoice not found." } as const;
    }

    const invoice = await tx.invoice.findUniqueOrThrow({
      where: { id: invoiceId },
      select: { status: true, sentAt: true, message: true, issuedSnapshot: true },
    });
    if (invoice.status === "DRAFT" || invoice.status === "VOID" ||
        !invoice.sentAt || !issuedInvoiceSchema.safeParse(invoice.issuedSnapshot).success) {
      return { status: 409, message: "Publish the invoice before editing its shared message." } as const;
    }

    const latest = await tx.invoiceMessageEdit.findFirst({
      where: { invoiceId },
      orderBy: { revision: "desc" },
      select: { revision: true, editedAt: true },
    });

    if (invoice.message === message) {
      return { status: 200, message, revision: latest?.revision ?? 0, editedAt: latest?.editedAt ?? null } as const;
    }

    const edit = await tx.invoiceMessageEdit.create({
      data: { invoiceId, previousMessage: invoice.message, editedById: userId, revision: (latest?.revision ?? 0) + 1 },
      select: { revision: true, editedAt: true },
    });
    await tx.invoice.update({ where: { id: invoiceId }, data: { message } });

    return { status: 200, message, ...edit } as const;
  });
}

export async function getSharedInvoice(token: string) {
  const invoice = await prisma.invoice.findFirst({
    where: { publicToken: token, status: { in: [...sharedStatuses] }, sentAt: { not: null } },
    select: {
      issuedSnapshot: true,
      status: true,
      sentAt: true,
      amountPaid: true,
      balance: true,
      message: true,
      installments: { select: {
        position: true,
        releasedAt: true,
        allocations: { select: { amount: true } },
      } },
      payments: {
        where: { status: "SUCCESS" },
        orderBy: [{ paidAt: "asc" }, { id: "asc" }],
        select: { amount: true, currency: true, method: true, paidAt: true, confirmedBy: true, receipt: { select: { id: true } } },
      },
      messageEdits: {
        orderBy: { revision: "asc" },
        select: { revision: true, previousMessage: true, editedAt: true },
      },
    },
  });
  if (!invoice) return null;

  const snapshot = issuedInvoiceSchema.safeParse(invoice.issuedSnapshot);
  if (!snapshot.success) return null;

  const progressByPosition = new Map(invoice.installments.map((installment) => [installment.position, installment]));
  return {
    ...snapshot.data,
    installments: snapshot.data.installments.map((installment) => {
      const progress = progressByPosition.get(installment.position);
      const paid = progress?.allocations.reduce((total, allocation) => total + allocation.amount, 0n) ?? 0n;
      const outstanding = BigInt(installment.amount) - paid;

      return {
        ...installment,
        releasedAt: progress?.releasedAt ?? null,
        amountPaid: paid.toString(),
        balance: (outstanding > 0n ? outstanding : 0n).toString(),
      };
    }),
    status: invoice.status,
    sentAt: invoice.sentAt,
    amountPaid: invoice.amountPaid.toString(),
    balance: invoice.balance.toString(),
    message: invoice.message,
    messageHistory: invoice.messageEdits,
    payments: invoice.payments.map(({ amount, receipt, ...payment }) => ({
      ...payment, amount: amount.toString(),
      receiptPath: receipt ? `/api/public/invoices/${token}/receipts/${receipt.id}` : null,
    })),
  };
}

export async function recordInvoiceOpen(token: string) {
  return prisma.$transaction(async (tx) => {
    const invoice = await tx.invoice.findFirst({
      where: { publicToken: token, status: { in: [...sharedStatuses] }, sentAt: { not: null } },
      select: {
        id: true, businessId: true, firstViewedAt: true, issuedSnapshot: true, notifyOnFirstView: true,
        business: { select: { owner: { select: { email: true } } } },
      },
    });
    const snapshot = issuedInvoiceSchema.safeParse(invoice?.issuedSnapshot);
    if (!invoice || !snapshot.success) return false;
    if (invoice.firstViewedAt) return true;

    const openedAt = new Date();
    const updated = await tx.invoice.updateMany({
      where: { id: invoice.id, firstViewedAt: null, status: { in: [...sharedStatuses] } },
      data: { firstViewedAt: openedAt },
    });
    if (!updated.count) return true;

    // A visible-open report is anonymous. Record the first report and queue one owner alert.
    await tx.invoiceEvent.create({ data: { invoiceId: invoice.id, type: "VIEWED", createdAt: openedAt } });
    const ownerEmail = invoice.business.owner.email;
    if (invoice.notifyOnFirstView && ownerEmail) {
      await tx.notification.create({ data: {
        businessId: invoice.businessId,
        invoiceId: invoice.id,
        event: "invoice_opened",
        nextAttemptAt: openedAt,
        channel: "EMAIL",
        recipient: ownerEmail,
        deduplicationKey: `invoice-opened:${invoice.id}`,
        payload: { number: snapshot.data.number, openedAt: openedAt.toISOString() },
      } });
    }

    return true;
  });
}

export async function releaseInvoiceInstallment(workspaceId: string, invoiceId: string, installmentId: string, userId: string) {
  return prisma.$transaction(async (tx) => {
    if (!await lockManagedInvoice(tx, workspaceId, invoiceId, userId)) {
      return { status: 404, message: "Invoice not found." } as const;
    }

    const invoice = await tx.invoice.findUniqueOrThrow({
      where: { id: invoiceId },
      select: { status: true, type: true, issuedSnapshot: true },
    });
    if (invoice.type !== "INVOICE" || !["SENT", "PART_PAID"].includes(invoice.status) ||
        !issuedInvoiceSchema.safeParse(invoice.issuedSnapshot).success) {
      return { status: 409, message: "Only an outstanding published invoice can release installments." } as const;
    }

    const installment = await tx.invoiceInstallment.findUnique({
      where: { invoiceId_id: { invoiceId, id: installmentId } },
      select: { position: true, requiresRelease: true, releasedAt: true },
    });
    if (!installment) return { status: 404, message: "Installment not found." } as const;
    if (!installment.requiresRelease) {
      return { status: 409, message: "This installment does not require manual release." } as const;
    }

    if (installment.releasedAt) return { status: 200, releasedAt: installment.releasedAt } as const;

    const releasedAt = new Date();
    await tx.invoiceInstallment.update({
      where: { invoiceId_id: { invoiceId, id: installmentId } }, data: { releasedAt },
    });
    await tx.invoiceEvent.create({
      data: { invoiceId, type: "INSTALLMENT_RELEASED", createdAt: releasedAt, metaJson: { position: installment.position } },
    });
    return { status: 200, releasedAt } as const;
  });
}

/** Closes an unpaid invoice or quote for good. The shared link stops working and no more reminders go out. */
export async function cancelInvoice(workspaceId: string, invoiceId: string, userId: string) {
  return prisma.$transaction(async (tx) => {
    if (!await lockManagedInvoice(tx, workspaceId, invoiceId, userId)) {
      return { status: 404, message: "Invoice not found." } as const;
    }

    const invoice = await tx.invoice.findUniqueOrThrow({
      where: { id: invoiceId },
      select: {
        status: true,
        recurringTemplate: { select: { id: true } },
        _count: { select: {
          payments: { where: { status: { not: "FAILED" } } },
          paymentAccounts: { where: { checkoutState: { in: ["REPORTED", "REVIEW"] } } },
        } },
      },
    });
    if (invoice.status === "VOID") return { status: 200 } as const;
    if (invoice.recurringTemplate) return { status: 409, message: "This draft is used for monthly invoices, so it can’t be removed." } as const;
    if (invoice._count.payments || !["DRAFT", "SENT"].includes(invoice.status)) {
      return { status: 409, message: "An invoice with a payment can’t be cancelled." } as const;
    }
    if (invoice._count.paymentAccounts) return { status: 409, message: "Your client says they’ve sent money for this one. Check that transfer first." } as const;

    await tx.invoice.update({ where: { id: invoiceId }, data: { status: "VOID" } });
    await tx.reminder.updateMany({ where: { invoiceId, status: "PENDING" }, data: { status: "CANCELED" } });
    return { status: 200 } as const;
  });
}
