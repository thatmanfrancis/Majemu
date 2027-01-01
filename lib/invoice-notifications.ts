import "server-only";
import { openOwner } from "@/lib/close-account";
import { EmailLimitError, sendEmail } from "@/lib/email";
import { money, showDay } from "@/lib/dash/display";
import { publicInvoicePath } from "@/lib/invoice-sharing";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { workspaceAccess } from "@/lib/workspaces";
import { issuedInvoiceSchema } from "@/validations/issued-invoices";

const maxAttempts = 5;
const leaseMs = 120_000;
/** One run sends this many at most, and starts no more after a minute, so that it ends before the next one. */
const emailsARun = 100;
const sendForMs = 60_000;
/** Resend allows 10 requests a second, and sign-up codes need room too. */
const pauseMs = 250;
/** How long everything waits after Resend says that we've sent too much. */
const limitedMs = 15 * 60_000;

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
    where: { channel: "EMAIL", status: "PENDING", scheduledAt: { lte: now }, notification: { is: null }, invoice: { business: openOwner } },
    orderBy: { scheduledAt: "asc" },
    take: emailsARun,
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

const minutes = 60_000;
/** Queues an email to the client with the link to a shared invoice or quote. A client without an address gets the one given here. */
export async function emailInvoice(workspaceId: string, invoiceId: string, userId: string, email?: string) {
  const { invoiceEmailsADay } = await getSettings();
  return prisma.$transaction(async (tx) => {
    // One at a time for each business, so that two taps can't send two emails or pass the limit.
    await tx.$queryRaw`SELECT id FROM "Business" WHERE id = ${workspaceId} FOR UPDATE`;
    const workspace = await tx.business.findFirst({ where: { id: workspaceId, ...workspaceAccess(userId, "manage") }, select: { id: true } });
    const invoice = workspace && await tx.invoice.findFirst({
      where: { id: invoiceId, businessId: workspaceId },
      select: {
        id: true, status: true, sentAt: true, publicToken: true, balance: true, message: true, issuedSnapshot: true,
        client: { select: { id: true, email: true } },
      },
    });
    if (!invoice) return { status: 404, message: "Invoice not found." } as const;
    const snapshot = issuedInvoiceSchema.safeParse(invoice.issuedSnapshot);
    if (!invoice.sentAt || invoice.status === "VOID" || !snapshot.success) return { status: 409, message: "Share it first, then send the link." } as const;

    const recipient = invoice.client.email ?? email;
    if (!recipient) return { status: 422, message: "Add an email address for this client." } as const;
    const askedAt = new Date();
    const since = (milliseconds: number) => ({ gt: new Date(askedAt.getTime() - milliseconds).toISOString() });
    const asked = { businessId: workspaceId, event: "invoice_sent" };
    const recent = await tx.notification.findFirst({
      where: { ...asked, invoiceId, status: { not: "FAILED" }, payload: { path: ["askedAt"], ...since(10 * minutes) } },
      select: { id: true },
    });
    if (recent) return { status: 409, message: "You just emailed this one. Give it a few minutes before you send it again." } as const;
    const today = await tx.notification.count({ where: { ...asked, payload: { path: ["askedAt"], ...since(24 * 60 * minutes) } } });
    if (today >= invoiceEmailsADay) return { status: 429, message: "That’s a lot of emails for one day. Send this one by WhatsApp, or try again tomorrow." } as const;

    if (!invoice.client.email) await tx.client.update({ where: { id: invoice.client.id }, data: { email: recipient } });
    const { number, type, seller, client, currency, total, dueDate } = snapshot.data;
    const quote = type === "QUOTE";
    const paid = invoice.status === "PAID";
    await tx.notification.create({ data: {
      businessId: workspaceId, invoiceId, channel: "EMAIL", recipient, event: "invoice_sent", nextAttemptAt: askedAt,
      payload: {
        number, askedAt: askedAt.toISOString(),
        publicPath: publicInvoicePath(invoice.publicToken),
        subject: quote ? `Your price from ${seller.name}` : `Invoice ${number} from ${seller.name}`,
        lines: [
          `Hello ${client.name},`,
          quote
            ? `${seller.name} sent you a price of ${money(total, currency)}${dueDate ? `, good until ${showDay(dueDate, true)}` : ""}.`
            : paid
              ? `Your invoice from ${seller.name} is paid in full.`
              : `${seller.name} sent you an invoice with ${money(invoice.balance, currency)} to pay${dueDate ? `. It’s due ${showDay(dueDate, true)}` : ""}.`,
          ...(invoice.message ? [`“${invoice.message}”`] : []),
          quote ? "See it and say yes here:" : paid ? "See it and your receipts here:" : "See it and pay here:",
        ],
      },
    } });
    return { status: 202, recipient } as const;
  });
}

function minorMoney(value: string, currency: string) {
  const amount = BigInt(value);
  return `${currency} ${amount / 100n}.${(amount % 100n).toString().padStart(2, "0")}`;
}

function buildEmail(event: string, payload: unknown, origin: string) {
  if (event === "team_invite") {
    const { subject, lines } = payload as { subject: string; lines: string[] };
    return { subject: subject.replace(/\s+/g, " "), text: [...lines, new URL("/desk/begin", origin)].join("\n\n") };
  }
  if (!payload || typeof payload !== "object" || !("number" in payload) || typeof payload.number !== "string") {
    throw new Error("Missing invoice number");
  }
  const number = payload.number;
  if (event === "invoice_opened") return {
    subject: `Invoice ${number} opened`,
    text: `Someone opened the shared link for invoice ${number}.`,
  };
  if (event === "invoice_sent" && "publicPath" in payload && typeof payload.publicPath === "string" &&
      "subject" in payload && typeof payload.subject === "string" && "lines" in payload && Array.isArray(payload.lines)) {
    return {
      // A name can hold a line break, which a subject can't.
      subject: payload.subject.replace(/\s+/g, " "),
      text: [...payload.lines, new URL(payload.publicPath.replace("/api/public/invoices/", "/invoice/"), origin)].join("\n\n"),
    };
  }
  if (event === "quote_accepted" && "client" in payload && typeof payload.client === "string" &&
      "deskPath" in payload && typeof payload.deskPath === "string") {
    return {
      subject: `${payload.client} said yes to quote ${number}`,
      text: `${payload.client} said yes to the price on quote ${number}.\nTurn it into an invoice: ${new URL(payload.deskPath, origin)}`,
    };
  }
  if (["transfer_reported", "transfer_confirmed", "transfer_review"].includes(event)) {
    const { subject, lines, deskPath } = payload as unknown as { subject: string; lines: string[]; deskPath: string };
    return { subject: subject.replace(/\s+/g, " "), text: [...lines, new URL(deskPath, origin)].join("\n\n") };
  }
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

/** The emails that go to a business's client. The rest go to the business or its team. */
const toClients = new Set(["invoice_sent", "payment_reminder", "recurring_invoice", "payment_receipt"]);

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
    where: { channel: "EMAIL", status: "PENDING", nextAttemptAt: { lte: now }, attemptCount: { lt: maxAttempts }, business: openOwner },
    orderBy: { nextAttemptAt: "asc" },
    take: emailsARun,
    include: { business: { select: { owner: { select: { email: true } } } } },
  });
  const { repliesTo } = await getSettings();
  let sent = 0;
  let failed = 0;
  let canceled = 0;
  const stopAt = Date.now() + sendForMs;

  for (const [index, job] of jobs.entries()) {
    if (index) await new Promise((resolve) => setTimeout(resolve, pauseMs));
    if (Date.now() > stopAt) break;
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
      await sendEmail(job.recipient, email.subject, email.text, {
        idempotencyKey: `majemu-notification/${job.id}`,
        replyTo: repliesTo === "BUSINESS" && toClients.has(job.event) ? job.business.owner.email : undefined,
      });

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
      if (error instanceof EmailLimitError) {
        // Nothing is wrong with this email, so it keeps its tries. The rest would be refused too.
        await prisma.notification.updateMany({
          where: { id: job.id, status: "PENDING", attemptCount: attempt },
          data: { attemptCount: job.attemptCount, nextAttemptAt: new Date(Date.now() + limitedMs), lastError: error.name },
        });
        console.error("Resend refused an email because of its sending limit");
        break;
      }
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
