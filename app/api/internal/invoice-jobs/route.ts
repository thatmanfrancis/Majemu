import { timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { verifyReportedBankTransfers } from "@/lib/bank-verification";
import { sendCampaigns } from "@/lib/campaigns";
import { deleteClosedAccounts } from "@/lib/delete-account";
import { queueDueReminders, sendQueuedInvoiceEmails } from "@/lib/invoice-notifications";
import { generateRecurringInvoices } from "@/lib/recurring-invoices";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(request: Request) {
  const secret = process.env.INVOICE_JOBS_SECRET;
  const header = request.headers.get("authorization");
  if (!secret || secret.length < 32) return new Response(null, { status: 503 });
  const expected = Buffer.from(`Bearer ${secret}`);
  const supplied = Buffer.from(header ?? "");
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
    return new Response(null, { status: 401 });
  }

  const now = new Date();
  // The admin shows this, so that a timer that has stopped gets noticed.
  await prisma.jobRun.upsert({ where: { id: 1 }, create: { id: 1, ranAt: now }, update: { ranAt: now } });
  await prisma.passwordSignInAttempt.deleteMany({ where: { windowStartsAt: { lt: new Date(now.getTime() - 86_400_000) } } });
  const bankTransfers = await verifyReportedBankTransfers();
  const recurring = await generateRecurringInvoices(now);
  const remindersQueued = await queueDueReminders(now);
  const notifications = await sendQueuedInvoiceEmails(new Date());
  const accounts = await deleteClosedAccounts(now);
  const campaigns = await sendCampaigns(new Date());
  return Response.json({ bankTransfers, recurring, remindersQueued, notifications, accounts, campaigns });
}
