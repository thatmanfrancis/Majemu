import "server-only";
import { sendEmail } from "@/lib/email";
import { prisma } from "@/lib/prisma";

const maxAttempts = 5;
const leaseMs = 120_000;

async function reminderHasBalance(reminderId: string) {
  const reminder = await prisma.reminder.findUnique({
    where: { id: reminderId },
    select: {
      status: true,
      invoice: { select: { status: true, balance: true } },
      installment: { select: {
        amount: true, requiresRelease: true, releasedAt: true, allocations: { select: { amount: true } },
      } },
    },
  });
  if (!reminder || reminder.status !== "PENDING" || !["SENT", "PART_PAID"].includes(reminder.invoice.status) || reminder.invoice.balance <= 0n) return false;
  const installment = reminder.installment;
  if (!installment) return true;

  // Compare with the current ledger, not the amount that was due when this job was scheduled.
  return installment.amount > installment.allocations.reduce((sum, entry) => sum + entry.amount, 0n);
}

export async function queueDueReminders(now: Date) {
  const due = await prisma.reminder.findMany({
    where: { channel: "EMAIL", status: "PENDING", scheduledAt: { lte: now }, notification: { is: null } },
    orderBy: { scheduledAt: "asc" },
    take: 25,
    select: {
      id: true, recipient: true, invoiceId: true,
      invoice: { select: { businessId: true, number: true, publicToken: true } },
    },
  });
  let queued = 0;
  for (const reminder of due) {
    if (!reminder.recipient || !await reminderHasBalance(reminder.id)) {
      await prisma.reminder.updateMany({ where: { id: reminder.id, status: "PENDING" }, data: { status: "CANCELED" } });
      continue;
    }

    const result = await prisma.notification.createMany({
      data: {
        businessId: reminder.invoice.businessId, invoiceId: reminder.invoiceId, reminderId: reminder.id, channel: "EMAIL",
        recipient: reminder.recipient, event: "payment_reminder", nextAttemptAt: now, deduplicationKey: `reminder:${reminder.id}`,
        payload: { number: reminder.invoice.number, publicPath: `/api/public/invoices/${reminder.invoice.publicToken}` },
      },
      skipDuplicates: true,
    });
    queued += result.count;
  }
  return queued;
}

function minorMoney(value: string, currency: string) {
  const amount = BigInt(value);
  return `${currency} ${amount / 100n}.${(amount % 100n).toString().padStart(2, "0")}`;
}

function buildEmail(event: string, payload: unknown, origin: string) {
  if (!payload || typeof payload !== "object" || !("number" in payload) || typeof payload.number !== "string") {
    throw new Error("Missing invoice number");
  }
  const number = payload.number;
  if (event === "invoice_opened") return {
    subject: `Invoice ${number} opened`,
    text: `Someone opened the shared link for invoice ${number}.`,
  };
  if (event === "payment_receipt" && "receiptPath" in payload && typeof payload.receiptPath === "string" &&
      "amount" in payload && typeof payload.amount === "string" &&
      "balance" in payload && typeof payload.balance === "string" &&
      "currency" in payload && typeof payload.currency === "string") {
    return {
      subject: `Payment receipt for ${number}`,
      text: `Payment received: ${minorMoney(payload.amount, payload.currency)}.\nBalance remaining: ${minorMoney(payload.balance, payload.currency)}.\nReceipt: ${new URL(payload.receiptPath.replace("/api/public/invoices/", "/invoice/"), origin)}`,
    };
  }
  if ((event === "payment_reminder" || event === "recurring_invoice") && "publicPath" in payload && typeof payload.publicPath === "string") {
    const link = new URL(payload.publicPath.replace("/api/public/invoices/", "/invoice/"), origin);
    return event === "payment_reminder"
      ? { subject: `Payment reminder for ${number}`, text: `Invoice ${number} has an outstanding balance. View the latest balance: ${link}` }
      : { subject: `Your invoice ${number}`, text: `View invoice ${number} and its payment details: ${link}` };
  }
  throw new Error("Unsupported email notification");
}

export async function sendQueuedInvoiceEmails(now: Date) {
  const origin = process.env.AUTH_URL;
  if (!origin) throw new Error("AUTH_URL is required for invoice email links");

  // Exhausted jobs may be left pending if a previous worker crashed during its last attempt.
  const exhausted = await prisma.notification.findMany({
    where: { channel: "EMAIL", status: "PENDING", attemptCount: { gte: maxAttempts }, nextAttemptAt: { lte: now } },
    take: 25,
    select: { id: true, reminderId: true },
  });
  for (const job of exhausted) {
    await prisma.$transaction(async (tx) => {
      const failed = await tx.notification.updateMany({ where: { id: job.id, status: "PENDING" }, data: { status: "FAILED" } });
      if (failed.count && job.reminderId) {
        await tx.reminder.updateMany({ where: { id: job.reminderId, status: "PENDING" }, data: { status: "FAILED" } });
      }
    });
  }

  const jobs = await prisma.notification.findMany({
    where: { channel: "EMAIL", status: "PENDING", nextAttemptAt: { lte: now }, attemptCount: { lt: maxAttempts } },
    orderBy: { nextAttemptAt: "asc" },
    take: 5,
  });
  let sent = 0;
  let failed = 0;
  let canceled = 0;

  for (const job of jobs) {
    // A lease prevents two workers from sending the same job concurrently. The provider key
    // covers retries if delivery is accepted before the worker saves the successful result.
    const claimed = await prisma.notification.updateMany({
      where: { id: job.id, status: "PENDING", attemptCount: job.attemptCount, nextAttemptAt: { lte: now } },
      data: { attemptCount: { increment: 1 }, nextAttemptAt: new Date(Date.now() + leaseMs) },
    });
    if (!claimed.count) continue;

    const attempt = job.attemptCount + 1;
    try {
      if (job.reminderId && !await reminderHasBalance(job.reminderId)) {
        await prisma.$transaction(async (tx) => {
          await tx.notification.updateMany({ where: { id: job.id, status: "PENDING", attemptCount: attempt }, data: { status: "CANCELED" } });
          await tx.reminder.updateMany({ where: { id: job.reminderId!, status: "PENDING" }, data: { status: "CANCELED" } });
        });
        canceled++;
        continue;
      }
      if (!job.recipient) throw new Error("Missing email recipient");
      const email = buildEmail(job.event, job.payload, origin);
      await sendEmail(job.recipient, email.subject, email.text, `majemu-notification/${job.id}`);

      const sentAt = new Date();
      await prisma.$transaction(async (tx) => {
        const saved = await tx.notification.updateMany({
          where: { id: job.id, status: "PENDING", attemptCount: attempt },
          data: { status: "SENT", sentAt, lastError: null },
        });
        if (saved.count && job.reminderId) {
          await tx.reminder.updateMany({ where: { id: job.reminderId, status: "PENDING" }, data: { status: "SENT", sentAt } });
          await tx.invoiceEvent.create({ data: { invoiceId: job.invoiceId!, type: "REMINDER", createdAt: sentAt } });
        }
      });
      sent++;
    } catch (error) {
      await prisma.$transaction(async (tx) => {
        const terminal = attempt >= maxAttempts;
        const updated = await tx.notification.updateMany({
          where: { id: job.id, status: "PENDING", attemptCount: attempt },
          data: {
            status: terminal ? "FAILED" : "PENDING",
            nextAttemptAt: new Date(Date.now() + 60_000 * 2 ** attempt),
            lastError: error instanceof Error ? error.name : "UnknownError",
          },
        });
        if (updated.count && terminal && job.reminderId) {
          await tx.reminder.updateMany({ where: { id: job.reminderId, status: "PENDING" }, data: { status: "FAILED" } });
        }
      });
      failed++;
    }
  }
  return { sent, failed, canceled };
}
