import "server-only";
import { Prisma } from "@prisma/client";
import { daysToReopen } from "@/lib/close-account";
import { unlinkMonoAccount } from "@/lib/mono";
import { prisma } from "@/lib/prisma";

const none = Prisma.DbNull;
const accountsARun = 5;

/** Deletes what is private in accounts that were closed 30 days ago or longer. One that fails is tried again on the next run. */
export async function deleteClosedAccounts(now: Date) {
  const cutoff = new Date(now.getTime() - daysToReopen * 86_400_000);
  const due = await prisma.user.findMany({ where: { closedAt: { lte: cutoff }, deletedAt: null }, orderBy: { closedAt: "asc" }, take: accountsARun, select: { id: true } });
  let deleted = 0;
  let failed = 0;
  for (const { id } of due) {
    try {
      if (await deleteAccount(id, cutoff, now)) deleted++;
    } catch (error) {
      failed++;
      console.error("A closed account could not be deleted", id, error instanceof Error ? error.name : "UnknownError");
    }
  }
  await unlinkBanks();
  return { deleted, failed };
}

/** Kept apart from the deleting, so that nothing waits on Mono. The ID alone says nothing about the bank account. */
async function unlinkBanks() {
  if (!process.env.MONO_SECRET_KEY) return;
  const linked = await prisma.business.findMany({
    where: { owner: { deletedAt: { not: null } }, OR: [{ monoAccountId: { not: null } }, { monoPendingAccountId: { not: null } }] },
    take: accountsARun,
    select: { id: true, monoAccountId: true, monoPendingAccountId: true },
  });
  for (const { id, monoAccountId, monoPendingAccountId } of linked) {
    try {
      for (const account of new Set([monoAccountId, monoPendingAccountId])) if (account) await unlinkMonoAccount(account);
      await prisma.business.update({ where: { id }, data: { monoAccountId: null, monoPendingAccountId: null } });
    } catch {
      console.error("A bank connection could not be ended", id);
    }
  }
}

async function deleteAccount(userId: string, cutoff: Date, now: Date) {
  return prisma.$transaction(
    async (tx) => {
      // Opening the account again takes the same lock, so an account is either opened or deleted.
      const [locked] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM "User" WHERE id = ${userId} AND "closedAt" <= ${cutoff} AND "deletedAt" IS NULL FOR UPDATE
      `;
      if (!locked) return false;

      for (const { id } of await tx.business.findMany({ where: { ownerId: userId }, select: { id: true } })) await clearBusiness(tx, id);

      const theirs = { where: { userId } };
      await tx.businessMember.deleteMany(theirs);
      await tx.account.deleteMany(theirs);
      await tx.session.deleteMany(theirs);
      await tx.emailVerificationToken.deleteMany(theirs);
      await tx.passwordResetToken.deleteMany(theirs);
      await tx.user.update({
        where: { id: userId },
        data: { name: null, email: null, phone: null, image: null, passwordHash: null, telegramChatId: null, whatsappNumber: null, emailVerified: null, deletedAt: now },
      });
      return true;
    },
    { timeout: 60_000 },
  );
}

/** Invoices that a customer has been sent stay as they were, with their receipts. Everything else about the business goes. */
async function clearBusiness(tx: Prisma.TransactionClient, businessId: string) {
  const ours = { where: { businessId } };
  await tx.expenseEvent.deleteMany({ where: { expense: { businessId } } });
  await tx.expense.deleteMany(ours);
  await tx.notification.deleteMany(ours);
  await tx.reminder.deleteMany({ where: { invoice: { businessId } } });
  await tx.teamInvite.deleteMany(ours);
  await tx.businessMember.deleteMany(ours);
  await tx.subscription.deleteMany(ours);
  await tx.invoice.updateMany({ ...ours, data: { recurringId: null, recurringDate: null } });
  await tx.recurringInvoice.deleteMany(ours);

  const sent = { type: "INVOICE", sentAt: { not: null }, status: { in: ["SENT", "PART_PAID", "PAID"] } } satisfies Prisma.InvoiceWhereInput;
  const invoice = { businessId, NOT: sent } satisfies Prisma.InvoiceWhereInput;
  await tx.paymentAllocation.deleteMany({ where: { payment: { invoice } } });
  await tx.paymentReceipt.deleteMany({ where: { payment: { invoice } } });
  await tx.paymentRefund.deleteMany({ where: { payment: { invoice } } });
  await tx.payment.deleteMany({ where: { invoice } });
  await tx.paymentAccount.deleteMany({ where: { invoice } });
  await tx.invoiceInstallment.deleteMany({ where: { invoice } });
  await tx.invoiceEvent.deleteMany({ where: { invoice } });
  await tx.invoiceMessageEdit.deleteMany({ where: { invoice } });
  await tx.invoiceItem.deleteMany({ where: { invoice } });
  await tx.invoice.deleteMany({ where: invoice });

  // The customer's page reads the copy that was made when the invoice was sent, so these can go from the ones that stay.
  await tx.invoiceItem.updateMany({ ...ours, data: { itemId: null } });
  await tx.item.deleteMany(ours);
  await tx.invoice.updateMany({ ...ours, data: { notes: null, bankTransferDetails: none, sellerSnapshot: none, clientSnapshot: none } });
  await tx.paymentAccount.updateMany({ where: { invoice: { businessId } }, data: { accountNumber: null, bankName: null, accountName: null, checkoutEmail: null, checkoutUrl: null } });
  await tx.payment.updateMany({ where: { invoice: { businessId } }, data: { rawPayloadJson: none } });
  await tx.paymentRefund.updateMany({ where: { payment: { invoice: { businessId } } }, data: { reason: null } });
  await tx.client.deleteMany({ where: { businessId, invoices: { none: {} } } });
  await tx.client.updateMany({ ...ours, data: { name: "Client", email: null, phone: null, address: null, notes: null, whatsappNumber: null, whatsappOptedInAt: null } });

  const kept = await tx.invoice.findMany({ ...ours, select: { issuedSnapshot: true, payments: { select: { receipt: { select: { invoiceSnapshot: true } } } } } });
  const papers = JSON.stringify(kept.flatMap(({ issuedSnapshot, payments }) => [issuedSnapshot, ...payments.map(({ receipt }) => receipt?.invoiceSnapshot)]));
  const logos = await tx.businessLogo.findMany({ ...ours, select: { id: true } });
  await tx.businessLogo.deleteMany({ where: { id: { in: logos.flatMap(({ id }) => (papers.includes(id) ? [] : [id])) } } });

  // The row itself stays, because the kept invoices and the bank connection that is still to be ended hang from it.
  await tx.business.update({
    where: { id: businessId },
    data: { name: "Closed business", logoUrl: null, address: null, taxId: null, bankTransferDetails: none, invoiceStyle: none, paystackSubaccountCode: null },
  });
}
