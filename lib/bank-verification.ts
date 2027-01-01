import "server-only";
import type { Prisma } from "@prisma/client";
import { openOwner } from "@/lib/close-account";
import { readMonoAccount, readMonoCredits } from "@/lib/mono";
import { confirmBankCredit } from "@/lib/payments";
import { prisma } from "@/lib/prisma";
import { bankTransferDetailsSchema } from "@/validations/bank-transfer";

const recheckMs = 120_000;
const attemptFields = {
  id: true, invoiceId: true, providerRef: true, expectedAmount: true, createdAt: true,
  invoice: { select: { bankTransferDetails: true, business: { select: { monoAccountId: true } } } },
} satisfies Prisma.PaymentAccountSelect;
type Attempt = Prisma.PaymentAccountGetPayload<{ select: typeof attemptFields }>;

function readBankFeed(accountId: string) {
  return Promise.all([readMonoAccount(accountId), readMonoCredits(accountId)])
    .then(([account, credits]) => ({ account, credits }));
}

function dueForCheck(now: Date): Prisma.PaymentAccountWhereInput {
  return {
    provider: "DIRECT_BANK", checkoutState: "REPORTED",
    OR: [{ bankCheckedAt: null }, { bankCheckedAt: { lte: new Date(now.getTime() - recheckMs) } }],
  };
}

async function checkAttempt(attempt: Attempt, feed: typeof readBankFeed) {
  const accountId = attempt.invoice.business.monoAccountId;
  const bank = bankTransferDetailsSchema.safeParse(attempt.invoice.bankTransferDetails);
  if (!accountId || !bank.success) return "unmatched";

  // Claim each report before reading the feed. A click and the background job share the same cooldown.
  const now = new Date();
  const claim = await prisma.paymentAccount.updateMany({
    where: { id: attempt.id, ...dueForCheck(now) },
    data: { bankCheckedAt: now },
  });
  if (!claim.count) return "unmatched";

  const { account, credits } = await feed(accountId);
  if (account.account_number !== bank.data.accountNumber || account.institution.bank_code !== bank.data.bankCode) return "unmatched";

  // Similar amounts or ambiguous narration stay pending for manual review.
  const matching = credits.filter((credit) => {
    const references = credit.narration.toUpperCase().match(/\bMJM-[A-F0-9]{16}\b/g);
    return references?.length === 1 && references[0] === attempt.providerRef &&
      BigInt(credit.amount) === attempt.expectedAmount && new Date(credit.date) >= attempt.createdAt;
  });
  if (matching.length !== 1) return "unmatched";

  const [credit] = matching;
  return confirmBankCredit({
    attemptId: attempt.id, invoiceId: attempt.invoiceId, monoAccountId: accountId,
    transactionId: credit.transactionId, amount: BigInt(credit.amount), paidAt: new Date(credit.date),
  });
}

export async function checkReportedBankTransfer(token: string, reference: string) {
  if (!process.env.MONO_SECRET_KEY) return "unmatched";
  const attempt = await prisma.paymentAccount.findFirst({
    where: { ...dueForCheck(new Date()), providerRef: reference, invoice: { publicToken: token, business: openOwner } },
    select: attemptFields,
  });
  if (!attempt) return "unmatched";

  try {
    return await checkAttempt(attempt, readBankFeed);
  } catch {
    console.error("Bank credit check failed", attempt.id);
    return "unmatched";
  }
}

export async function verifyReportedBankTransfers() {
  if (!process.env.MONO_SECRET_KEY) return { confirmed: 0, held: 0, failed: 0, enabled: false };

  const due = await prisma.paymentAccount.findMany({
    where: { ...dueForCheck(new Date()), invoice: { business: { monoAccountId: { not: null }, ...openOwner } } },
    orderBy: [{ bankCheckedAt: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }],
    take: 5,
    select: attemptFields,
  });
  const cache = new Map<string, ReturnType<typeof readBankFeed>>();
  function readOnce(accountId: string) {
    const existing = cache.get(accountId);
    if (existing) return existing;
    const pending = readBankFeed(accountId);
    cache.set(accountId, pending);
    return pending;
  }

  let confirmed = 0;
  let held = 0;
  let failed = 0;
  for (const attempt of due) {
    try {
      const outcome = await checkAttempt(attempt, readOnce);
      if (outcome === "confirmed") confirmed++;
      if (outcome === "held") held++;
    } catch {
      failed++;
      console.error("Bank credit check failed", attempt.id);
    }
  }
  return { confirmed, held, failed, enabled: true };
}
