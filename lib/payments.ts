import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { Prisma, type PaymentMethod } from "@prisma/client";
import { money } from "@/lib/dash/display";
import { prisma } from "@/lib/prisma";
import { workspaceAccess } from "@/lib/workspaces";
import { bankTransferDetailsSchema } from "@/validations/bank-transfer";
import { issuedInvoiceSchema } from "@/validations/issued-invoices";

const payableStatuses = ["SENT", "PART_PAID"] as const;
const directProvider = "DIRECT_BANK";
const openTransferStates = ["READY", "REPORTED", "REVIEW"] as const;
const awaitingConfirmation = ["REPORTED", "REVIEW"] as const;

type ApiResult = {
  status: number; message?: string; reference?: string; receiptId?: string | null; balance?: string;
  state?: string; amount?: string; currency?: string;
  account?: { bankName: string; bankCode: string; accountNumber: string; accountName: string };
  code?: "POSSIBLE_DUPLICATE"; match?: PossibleMatch;
};

type PossibleMatch = { amount: string; reference?: string; paidAt?: Date | null };

export async function beginBankTransfer(token: string, scope: "NEXT_INSTALLMENT" | "FULL_BALANCE"): Promise<ApiResult> {
  return prisma.$transaction(async (tx) => {
    const found = await tx.invoice.findUnique({ where: { publicToken: token }, select: { id: true, business: { select: { owner: { select: { closedAt: true } } } } } });
    if (!found) return { status: 404, message: "Invoice not found." };
    if (found.business.owner.closedAt) return { status: 409, message: "This business no longer uses Majemu. Ask them how they would like to be paid." };

    await lockInvoice(tx, found.id);
    const invoice = await tx.invoice.findUniqueOrThrow({ where: { id: found.id }, select: invoicePaymentSelect });
    if (!invoice.sentAt || invoice.status === "VOID" || !issuedInvoiceSchema.safeParse(invoice.issuedSnapshot).success) {
      return { status: 404, message: "Invoice not found." };
    }
    if (invoice.type !== "INVOICE" || !payableStatuses.some((status) => status === invoice.status) || invoice.balance <= 0n) {
      return { status: 409, message: "This invoice has no balance available for checkout." };
    }
    const account = bankTransferDetailsSchema.safeParse(invoice.bankTransferDetails);
    if (invoice.currency !== "NGN" || !account.success) {
      return { status: 409, message: "Direct transfer details were not set when this invoice was published." };
    }

    const next = scope === "NEXT_INSTALLMENT"
      ? invoice.installments.find((installment) => installmentBalance(installment) > 0n)
      : undefined;
    if (scope === "NEXT_INSTALLMENT" && (!next || (next.requiresRelease && !next.releasedAt))) {
      return { status: 409, message: "No installment is available to pay." };
    }
    const amount = next ? installmentBalance(next) : invoice.balance;
    if (amount <= 0n || amount > invoice.balance) return { status: 409, message: "This payment amount is unavailable." };

    // Reuse instructions for the same amount and installment. Instructions do not reserve or move funds.
    const existing = await tx.paymentAccount.findFirst({
      where: {
        invoiceId: invoice.id, provider: directProvider, checkoutScope: scope, installmentId: next?.id ?? null,
        expectedAmount: amount, checkoutState: { in: [...openTransferStates] },
      },
      select: { providerRef: true, checkoutState: true },
    });
    if (existing) return {
      status: 200, reference: existing.providerRef, state: existing.checkoutState === "READY" ? "AWAITING_TRANSFER" : "AWAITING_CONFIRMATION",
      amount: amount.toString(), currency: invoice.currency, account: account.data,
    };

    const reference = `MJM-${randomBytes(8).toString("hex").toUpperCase()}`;
    await tx.paymentAccount.create({
      data: {
        invoiceId: invoice.id, provider: directProvider, providerRef: reference, expectedAmount: amount,
        currency: invoice.currency, checkoutScope: scope, installmentId: next?.id, checkoutState: "READY", createdAt: new Date(),
        accountNumber: account.data.accountNumber, bankName: account.data.bankName, accountName: account.data.accountName,
      },
    });
    return { status: 201, reference, state: "AWAITING_TRANSFER", amount: amount.toString(), currency: invoice.currency, account: account.data };
  });
}

export async function reportBankTransfer(token: string, reference: string): Promise<ApiResult> {
  const where = {
    provider: directProvider, providerRef: reference,
    invoice: { publicToken: token, status: { in: ["SENT", "PART_PAID", "PAID"] as ("SENT" | "PART_PAID" | "PAID")[] } },
  };
  const reported = await prisma.$transaction(async (tx) => {
    // Only the first report changes the state, so a second tap adds nothing to the history.
    const [transfer] = await tx.paymentAccount.updateManyAndReturn({
      where: { ...where, checkoutState: "READY" }, data: { checkoutState: "REPORTED" },
      select: { invoiceId: true, expectedAmount: true },
    });
    if (transfer) {
      const event = await tx.invoiceEvent.create({ data: {
        invoiceId: transfer.invoiceId, type: "TRANSFER_REPORTED", metaJson: { reference, amount: transfer.expectedAmount.toString() },
      } });
      await tellOwner(tx, transfer.invoiceId, {
        event: reportedEmail, reference, key: event.id,
        write: ({ client, number, currency }) => {
          const amount = money(transfer.expectedAmount, currency);
          return {
            subject: `${client} says they sent ${amount}`,
            lines: [
              `${client} says they sent ${amount} for invoice ${number}. Their reference is ${reference}.`,
              "Look for it in your bank, then tell Majemu if it came or not:",
            ],
          };
        },
      });
    }
    return Boolean(transfer);
  });
  if (reported) return { status: 202, state: "AWAITING_CONFIRMATION" };

  const existing = await prisma.paymentAccount.findFirst({ where, select: { checkoutState: true } });
  if (awaitingConfirmation.some((state) => state === existing?.checkoutState)) return { status: 202, state: "AWAITING_CONFIRMATION" };
  if (existing?.checkoutState === "CONFIRMED") return { status: 200, state: "CONFIRMED" };
  return { status: 404, message: "Transfer reference not found." };
}

const reportedEmail = "transfer_reported";

/** Queues an email to the owner about a transfer, with a link to the invoice. */
async function tellOwner(tx: Prisma.TransactionClient, invoiceId: string, { event, reference, key, write }: {
  event: string; reference: string; key: string;
  write: (invoice: { client: string; number: string; currency: string }) => { subject: string; lines: string[] };
}) {
  const invoice = await tx.invoice.findUniqueOrThrow({
    where: { id: invoiceId },
    select: { businessId: true, number: true, currency: true, client: { select: { name: true } }, business: { select: { owner: { select: { email: true } } } } },
  });
  const recipient = invoice.business.owner.email;
  if (!recipient) return;
  await tx.notification.create({ data: {
    businessId: invoice.businessId, invoiceId, channel: "EMAIL", recipient, event, nextAttemptAt: new Date(), deduplicationKey: `${event}:${key}`,
    payload: { number: invoice.number, reference, deskPath: `/desk/invoices/${invoiceId}`, ...write({ ...invoice, client: invoice.client.name }) },
  } });
}

/** Once a transfer has an answer, an email that still waits to ask about it would only confuse the owner. */
async function stopAsking(tx: Prisma.TransactionClient, invoiceId: string, reference: string) {
  await tx.notification.updateMany({
    where: { invoiceId, event: reportedEmail, status: "PENDING", payload: { path: ["reference"], equals: reference } },
    data: { status: "CANCELED" },
  });
}

const invoicePaymentSelect = {
  id: true, businessId: true, publicToken: true, sentAt: true, number: true, status: true, type: true,
  total: true, amountPaid: true, balance: true, currency: true, issuedSnapshot: true, paidAt: true,
  receiptChannels: true, clientSnapshot: true, bankTransferDetails: true,
  client: { select: { whatsappNumber: true, whatsappOptedInAt: true } },
  installments: { orderBy: { position: "asc" }, select: {
    id: true, title: true, amount: true, requiresRelease: true, releasedAt: true,
    allocations: { select: { amount: true } },
  } },
} satisfies Prisma.InvoiceSelect;

type LedgerInvoice = Prisma.InvoiceGetPayload<{ select: typeof invoicePaymentSelect }>;

function installmentBalance(installment: LedgerInvoice["installments"][number]) {
  return installment.amount - installment.allocations.reduce((sum, allocation) => sum + allocation.amount, 0n);
}

async function lockInvoice(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT id FROM "Invoice" WHERE id = ${id} FOR UPDATE`;
}

function possibleDuplicate(match: PossibleMatch): ApiResult {
  return { status: 409, code: "POSSIBLE_DUPLICATE", match, message: "This may be a payment Majemu already knows about." };
}

// Find a payment that could be the same money as this transfer. Payments recorded before the
// client received the reference cannot be, and the seller may have said a payment is separate.
export function findRecordedMatch(
  tx: Prisma.TransactionClient,
  transfer: { id: string; invoiceId: string; expectedAmount: bigint; createdAt: Date },
  manualOnly = false,
) {
  return tx.payment.findFirst({
    where: {
      invoiceId: transfer.invoiceId, amount: transfer.expectedAmount, status: "SUCCESS", declaredSeparate: false,
      method: { in: ["TRANSFER", "MANUAL"] }, confirmedBy: manualOnly ? "MANUAL" : undefined,
      OR: [{ paymentAccountId: null }, { paymentAccountId: { not: transfer.id } }],
      receipt: { issuedAt: { gte: transfer.createdAt } },
    },
    orderBy: { receipt: { issuedAt: "desc" } },
    select: { id: true, paidAt: true, paymentAccountId: true },
  });
}

type PaymentInput = {
  amount: bigint; method: PaymentMethod; paidAt: Date;
  manual?: { requestId?: string; userId: string; separate?: boolean };
  transfer?: { id: string; bankCreditKey?: string; providerRef?: string };
};

async function postPayment(tx: Prisma.TransactionClient, invoice: LedgerInvoice, input: PaymentInput): Promise<ApiResult> {
  const snapshot = issuedInvoiceSchema.safeParse(invoice.issuedSnapshot);
  if (!snapshot.success || invoice.type !== "INVOICE" || !invoice.sentAt || invoice.status === "VOID") {
    return { status: 409, message: "This invoice cannot accept payments." };
  }

  const paymentAmount = invoice.amountPaid + input.amount;
  if (paymentAmount > 9_223_372_036_854_775_807n) return { status: 409, message: "The payment requires manual reconciliation." };
  const balance = paymentAmount >= invoice.total ? 0n : invoice.total - paymentAmount;
  let remaining = input.amount;
  const allocations = [];
  for (const installment of invoice.installments) {
    const due = installmentBalance(installment);
    const amount = remaining < due ? remaining : due;
    if (amount <= 0n) continue;
    remaining -= amount;
    allocations.push({ invoiceId: invoice.id, installmentId: installment.id, amount });
  }

  // Apply the confirmed credit and its audit records in the same transaction.
  const payment = await tx.payment.create({
    data: {
      invoiceId: invoice.id, amount: input.amount, currency: invoice.currency, method: input.method,
      paidAt: input.paidAt, status: "SUCCESS",
      confirmedBy: input.transfer?.providerRef ? "BANK_FEED" : "MANUAL",
      provider: input.transfer?.providerRef ? "MONO" : undefined, providerRef: input.transfer?.providerRef,
      recordedById: input.manual?.userId, manualRequestId: input.manual?.requestId, declaredSeparate: input.manual?.separate,
      bankCreditKey: input.transfer?.bankCreditKey, paymentAccountId: input.transfer?.id,
    },
    select: { id: true },
  });
  if (allocations.length) {
    await tx.paymentAllocation.createMany({ data: allocations.map((allocation) => ({ ...allocation, paymentId: payment.id })) });
  }
  const status = balance === 0n ? "PAID" : "PART_PAID";
  await tx.invoice.update({
    where: { id: invoice.id },
    data: {
      amountPaid: paymentAmount, balance, status, paidAt: status === "PAID" ? invoice.paidAt ?? input.paidAt : null,
      events: { create: { type: status, metaJson: {
        paymentId: payment.id, overpayment: (paymentAmount > invoice.total ? paymentAmount - invoice.total : 0n).toString(),
      } } },
    },
  });
  const receipt = await tx.paymentReceipt.create({
    data: { paymentId: payment.id, balanceAfter: balance, termsSnapshot: snapshot.data.terms, invoiceSnapshot: snapshot.data },
    select: { id: true },
  });

  const contact = invoice.clientSnapshot;
  const issuedEmail = contact && typeof contact === "object" && !Array.isArray(contact) && typeof contact.email === "string" ? contact.email : null;
  const issuedWhatsapp = contact && typeof contact === "object" && !Array.isArray(contact) && typeof contact.whatsappNumber === "string"
    ? contact.whatsappNumber : null;
  for (const channel of invoice.receiptChannels) {
    const recipient = channel === "EMAIL" ? issuedEmail :
      invoice.client.whatsappOptedInAt && issuedWhatsapp === invoice.client.whatsappNumber ? issuedWhatsapp : null;
    if (!recipient) continue;
    await tx.notification.create({ data: {
      businessId: invoice.businessId, invoiceId: invoice.id, paymentId: payment.id, channel, recipient, event: "payment_receipt", nextAttemptAt: new Date(),
      payload: {
        number: invoice.number, amount: input.amount.toString(), balance: balance.toString(), currency: invoice.currency,
        receiptPath: `/api/public/invoices/${invoice.publicToken}/receipts/${receipt.id}`,
      },
    } });
  }
  return { status: 201, receiptId: receipt.id, balance: balance.toString() };
}

export async function recordManualPayment(workspaceId: string, invoiceId: string, userId: string, input: {
  requestId: string; amount: string; method: PaymentMethod; paidAt?: string;
  transferReference?: string; bankTransactionReference?: string; separatePayment?: boolean;
}): Promise<ApiResult> {
  try {
    return await prisma.$transaction(async (tx) => {
      const workspace = await tx.business.findFirst({ where: { id: workspaceId, ...workspaceAccess(userId, "manage") }, select: { id: true } });
      if (!workspace) return { status: 404, message: "Invoice not found." };
      await lockInvoice(tx, invoiceId);

      const invoice = await tx.invoice.findFirst({ where: { id: invoiceId, businessId: workspaceId }, select: invoicePaymentSelect });
      if (!invoice) return { status: 404, message: "Invoice not found." };
      const amount = BigInt(input.amount);
      const previous = await tx.payment.findUnique({
        where: { invoiceId_manualRequestId: { invoiceId, manualRequestId: input.requestId } },
        select: { amount: true, method: true, receipt: { select: { id: true, balanceAfter: true } } },
      });
      if (previous) {
        if (previous.amount !== amount || previous.method !== input.method) return { status: 409, message: "This request ID was already used for a different payment." };
        return { status: 200, receiptId: previous.receipt?.id ?? null, balance: previous.receipt?.balanceAfter.toString() };
      }
      if (!payableStatuses.some((status) => status === invoice.status) || amount > invoice.balance || amount <= 0n) {
        return { status: 409, message: "The amount must be within the outstanding invoice balance." };
      }
      const paidAt = input.paidAt ? new Date(input.paidAt) : new Date();
      if (paidAt > new Date()) return { status: 422, message: "Payment date cannot be in the future." };

      let transfer: PaymentInput["transfer"];
      if (input.transferReference) {
        const attempt = await tx.paymentAccount.findUnique({
          where: { provider_providerRef: { provider: directProvider, providerRef: input.transferReference } },
        });
        if (!attempt || attempt.invoiceId !== invoice.id || attempt.expectedAmount !== amount ||
            (attempt.checkoutState !== "READY" && attempt.checkoutState !== "REPORTED")) {
          return { status: 409, message: "The reported transfer does not match this invoice and amount." };
        }
        const recorded = input.separatePayment ? null : await findRecordedMatch(tx, attempt);
        if (recorded) return possibleDuplicate({ amount: input.amount, reference: attempt.providerRef, paidAt: recorded.paidAt });
        const bank = bankTransferDetailsSchema.safeParse(invoice.bankTransferDetails);
        if (!bank.success) return { status: 409, message: "This invoice has no receiving account." };
        const bankCreditKey = input.bankTransactionReference && createHash("sha256")
          .update(JSON.stringify([bank.data.bankCode, bank.data.accountNumber, input.bankTransactionReference.toUpperCase()]))
          .digest("hex");
        transfer = { id: attempt.id, bankCreditKey };
      } else if (!input.separatePayment && (input.method === "TRANSFER" || input.method === "MANUAL")) {
        // Ask the seller instead of guessing when an open or recorded transfer has the same amount.
        const open = await tx.paymentAccount.findFirst({
          where: { invoiceId, provider: directProvider, expectedAmount: amount, checkoutState: { in: [...openTransferStates] } },
          orderBy: [{ checkoutState: "desc" }, { createdAt: "desc" }],
          select: { providerRef: true },
        });
        if (open) return possibleDuplicate({ amount: input.amount, reference: open.providerRef });
        const recorded = await tx.payment.findFirst({
          where: { invoiceId, amount, status: "SUCCESS", method: { in: ["TRANSFER", "MANUAL"] } },
          orderBy: { paidAt: "desc" },
          select: { paidAt: true },
        });
        if (recorded) return possibleDuplicate({ amount: input.amount, paidAt: recorded.paidAt });
      }

      const result = await postPayment(tx, invoice, { amount, paidAt, method: input.method, manual: { userId, requestId: input.requestId, separate: input.separatePayment }, transfer });
      if (result.status === 201 && transfer) {
        await tx.paymentAccount.update({ where: { id: transfer.id }, data: { checkoutState: "CONFIRMED" } });
        await stopAsking(tx, invoiceId, input.transferReference!);
      }
      return result;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { status: 409, message: "This bank transaction was already recorded." };
    }
    throw error;
  }
}

export async function answerTransferReview(workspaceId: string, invoiceId: string, userId: string, input: {
  transferReference: string; samePayment: boolean;
}): Promise<ApiResult> {
  try {
    return await prisma.$transaction(async (tx) => {
      const workspace = await tx.business.findFirst({ where: { id: workspaceId, ...workspaceAccess(userId, "manage") }, select: { id: true } });
      if (!workspace) return { status: 404, message: "Invoice not found." };
      await lockInvoice(tx, invoiceId);

      const invoice = await tx.invoice.findFirst({ where: { id: invoiceId, businessId: workspaceId }, select: invoicePaymentSelect });
      if (!invoice) return { status: 404, message: "Invoice not found." };
      const attempt = await tx.paymentAccount.findFirst({
        where: { invoiceId, provider: directProvider, providerRef: input.transferReference, checkoutState: { in: [...openTransferStates] } },
      });
      if (!attempt) return { status: 409, message: "This transfer is no longer waiting for an answer." };

      if (input.samePayment) {
        const recorded = await findRecordedMatch(tx, attempt);
        if (!recorded) return { status: 409, message: "No recorded payment matches this transfer." };
        // Close the transfer against the existing payment. The balance already includes this money.
        if (!recorded.paymentAccountId) {
          await tx.payment.update({ where: { id: recorded.id }, data: { paymentAccountId: attempt.id } });
        }
        await tx.paymentAccount.update({ where: { id: attempt.id }, data: { checkoutState: "CONFIRMED" } });
        await stopAsking(tx, invoiceId, attempt.providerRef);
        return { status: 200, balance: invoice.balance.toString() };
      }

      if (attempt.checkoutState !== "REVIEW" || !attempt.heldTransactionId || !attempt.heldPaidAt) {
        return { status: 409, message: "The bank check has not found this transfer yet." };
      }
      const result = await postPayment(tx, invoice, {
        amount: attempt.expectedAmount, paidAt: attempt.heldPaidAt, method: "TRANSFER",
        manual: { userId, separate: true }, transfer: { id: attempt.id, providerRef: attempt.heldTransactionId },
      });
      if (result.status === 201) {
        await tx.paymentAccount.update({ where: { id: attempt.id }, data: { checkoutState: "CONFIRMED" } });
      }
      return result;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { status: 409, message: "This bank transaction was already recorded." };
    }
    throw error;
  }
}

/**
 * The business looked and the money never came. The same reference opens again, so the client can report it
 * once they have really sent it, and the business can still record it if it turns up late.
 */
export async function markTransferMissing(workspaceId: string, invoiceId: string, userId: string, reference: string): Promise<ApiResult> {
  return prisma.$transaction(async (tx) => {
    const workspace = await tx.business.findFirst({ where: { id: workspaceId, ...workspaceAccess(userId, "manage") }, select: { id: true } });
    if (!workspace) return { status: 404, message: "Invoice not found." };
    // The bank check takes the same lock, so a transfer can't be found and missing at once.
    await lockInvoice(tx, invoiceId);
    const [transfer] = await tx.paymentAccount.updateManyAndReturn({
      where: { invoiceId, invoice: { businessId: workspaceId }, provider: directProvider, providerRef: reference, checkoutState: "REPORTED" },
      data: { checkoutState: "READY", bankCheckedAt: null },
      select: { expectedAmount: true },
    });
    if (!transfer) return { status: 409, message: "This transfer is no longer waiting for an answer." };
    await tx.invoiceEvent.create({ data: {
      invoiceId, type: "TRANSFER_NOT_FOUND", metaJson: { reference, amount: transfer.expectedAmount.toString(), recordedById: userId },
    } });
    await stopAsking(tx, invoiceId, reference);
    return { status: 200 };
  });
}

export async function confirmBankCredit(input: {
  attemptId: string; invoiceId: string; monoAccountId: string; transactionId: string; amount: bigint; paidAt: Date;
}): Promise<"confirmed" | "held" | "unmatched"> {
  try {
    return await prisma.$transaction(async (tx) => {
      await lockInvoice(tx, input.invoiceId);
      const attempt = await tx.paymentAccount.findUnique({ where: { id: input.attemptId } });
      if (!attempt || attempt.invoiceId !== input.invoiceId || attempt.provider !== directProvider ||
          attempt.checkoutState !== "REPORTED" || attempt.expectedAmount !== input.amount) return "unmatched";

      const invoice = await tx.invoice.findUniqueOrThrow({
        where: { id: input.invoiceId },
        select: { ...invoicePaymentSelect, business: { select: { monoAccountId: true } } },
      });
      if (invoice.business.monoAccountId !== input.monoAccountId) return "unmatched";

      if (await findRecordedMatch(tx, attempt, true)) {
        // The seller may have recorded this credit by hand. Leave the balance alone until they answer.
        await tx.paymentAccount.update({
          where: { id: attempt.id },
          data: { checkoutState: "REVIEW", heldTransactionId: input.transactionId, heldPaidAt: input.paidAt },
        });
        await stopAsking(tx, input.invoiceId, attempt.providerRef);
        await tellOwner(tx, input.invoiceId, {
          event: "transfer_review", reference: attempt.providerRef, key: attempt.id,
          write: ({ client, number, currency }) => {
            const amount = money(input.amount, currency);
            return {
              subject: `Is this the same ${amount}?`,
              lines: [
                `We found ${amount} from ${client} in your bank for invoice ${number}. You already recorded a payment of that amount.`,
                "Tell us if it’s the same money or a second payment:",
              ],
            };
          },
        });
        return "held";
      }

      const key = createHash("sha256").update(JSON.stringify(["mono", input.monoAccountId, input.transactionId])).digest("hex");
      const result = await postPayment(tx, invoice, {
        amount: input.amount, paidAt: input.paidAt, method: "TRANSFER",
        transfer: { id: attempt.id, bankCreditKey: key, providerRef: input.transactionId },
      });
      if (result.status !== 201) return "unmatched";
      await tx.paymentAccount.update({ where: { id: attempt.id }, data: { checkoutState: "CONFIRMED" } });
      await stopAsking(tx, input.invoiceId, attempt.providerRef);
      await tellOwner(tx, input.invoiceId, {
        event: "transfer_confirmed", reference: attempt.providerRef, key: attempt.id,
        write: ({ client, number, currency }) => {
          const amount = money(input.amount, currency);
          return {
            subject: `${client} paid ${amount}`,
            lines: [
              `We found ${amount} from ${client} in your bank and recorded it on invoice ${number}.`,
              result.balance === "0" ? "That’s all of it. See the invoice:" : `${money(result.balance!, currency)} is left to pay. See the invoice:`,
            ],
          };
        },
      });
      return "confirmed";
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return "unmatched";
    throw error;
  }
}
