import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { hash } from "bcryptjs";

// These tests write records, so they only run against a database named explicitly for testing.
const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl) throw new Error("Set TEST_DATABASE_URL to a disposable, migrated PostgreSQL database.");
process.env.DATABASE_URL = databaseUrl;
delete process.env.MONO_SECRET_KEY;

const { prisma } = await import("@/lib/prisma");
const { closeAccount, reopenAccount } = await import("@/lib/admin/changes");
const { countAccounts, listAccounts, listBusinesses } = await import("@/lib/admin/data");
const { deleteClosedAccounts } = await import("@/lib/delete-account");
const { signInWithPassword } = await import("@/lib/auth/credentials");
const { publishInvoice, getSharedInvoice, acceptQuote } = await import("@/lib/invoice-sharing");
const { getPublicReceipt } = await import("@/lib/payment-receipts");
const { beginBankTransfer, recordManualPayment } = await import("@/lib/payments");
const { queueDueReminders } = await import("@/lib/invoice-notifications");
const { generateRecurringInvoices } = await import("@/lib/recurring-invoices");
const { workspaceAccess } = await import("@/lib/workspaces");
const { expenseRecordingAccess } = await import("@/lib/expenses");

after(() => prisma.$disconnect());

const password = "correct horse battery";
const day = 86_400_000;
const daysAgo = (days: number) => new Date(Date.now() - days * day);
const secret = () => `private-${randomUUID()}`;
const address = () => `${secret()}@example.com`;
const person = async (more: object = {}) => prisma.user.create({ data: { name: secret(), email: address(), emailVerified: new Date(), passwordHash: await hash(password, 4), ...more } });

/** A business that used everything: paid and unpaid invoices, a quote, a draft, a monthly invoice, expenses, a team and a bank. */
async function setup() {
  const owner = await person({ phone: secret(), image: secret() });
  const staff = await person();
  const { id: businessId } = await prisma.business.create({
    data: { ownerId: owner.id, name: "Ada Studio", address: secret(), taxId: secret(), monoAccountId: randomUUID(), bankTransferDetails: { bankCode: "058", bankName: "GTBank", accountNumber: "0123456789", accountName: secret() } },
  });
  const logo = async () => (await prisma.businessLogo.create({ data: { businessId, digest: randomUUID().replaceAll("-", "").repeat(2), contentType: "image/png", bytes: new Uint8Array([1]) } })).id;
  const [usedLogo, oldLogo] = [await logo(), await logo()];
  await prisma.business.update({ where: { id: businessId }, data: { logoUrl: `/api/public/logos/${usedLogo}` } });
  await prisma.businessMember.create({ data: { businessId, userId: staff.id, role: "ADMIN" } });
  await prisma.teamInvite.create({ data: { businessId, email: address(), role: "STAFF" } });
  const client = await prisma.client.create({ data: { businessId, name: "Bello Foods", email: address(), phone: secret(), notes: secret() } });
  const unused = await prisma.client.create({ data: { businessId, name: secret() } });
  const item = await prisma.item.create({ data: { businessId, name: secret(), unitPrice: 500n } });
  const make = (more: object = {}) =>
    prisma.invoice.create({
      data: {
        businessId, clientId: client.id, number: randomUUID(), issueDate: new Date("2026-12-01"), subtotal: 500n, total: 500n, balance: 500n, notes: secret(),
        items: { create: { itemId: item.id, description: "Photos", qty: 1, unitPrice: 500n, lineTotal: 500n } }, ...more,
      },
    });
  const share = async (more: object = {}) => {
    const made = await make(more);
    assert.equal((await publishInvoice(businessId, made.id, owner.id)).status, 200);
    return made;
  };
  const paid = await share(), unpaid = await share(), quote = await share({ type: "QUOTE" }), draft = await make(), template = await make(), cancelled = await share();
  await prisma.invoice.update({ where: { id: cancelled.id }, data: { status: "VOID" } });
  const transfer = await beginBankTransfer(unpaid.publicToken, "FULL_BALANCE");
  assert.equal(transfer.status, 201);
  const payment = await recordManualPayment(businessId, paid.id, owner.id, { requestId: randomUUID(), amount: "500", method: "TRANSFER", paidAt: new Date().toISOString() } as unknown as Parameters<typeof recordManualPayment>[3]);
  assert.equal(payment.status, 201, payment.message);
  await prisma.recurringInvoice.create({ data: { businessId, templateId: template.id, nextIssueDate: new Date("2026-01-01"), anchorDay: 1 } });
  const expense = await prisma.expense.create({ data: { businessId, recordedById: staff.id, amount: 1n, currency: "NGN", incurredOn: new Date(), vendor: secret(), category: "Other", events: { create: { type: "CREATED", after: { vendor: secret() } } }, receipt: { create: { contentType: "image/png", size: 1, bytes: new Uint8Array([1]) } } } });
  const reminder = await prisma.reminder.create({ data: { invoiceId: unpaid.id, channel: "EMAIL", scheduledAt: new Date("2026-12-20"), recipient: address() } });
  await prisma.session.create({ data: { userId: owner.id, sessionToken: randomUUID(), expires: new Date(Date.now() + day) } });
  await prisma.account.create({ data: { userId: owner.id, type: "oauth", provider: "google", providerAccountId: randomUUID() } });
  const receipt = await prisma.paymentReceipt.findFirstOrThrow({ where: { payment: { invoiceId: paid.id } } });
  return { owner, staff, businessId, usedLogo, oldLogo, client, unused, paid, unpaid, quote, draft, template, cancelled, expense, reminder, receipt };
}
const signIn = (email: string) => signInWithPassword(email, password, "secret");
const opens = (userId: string, where: object) => prisma.business.count({ where: { AND: [where, { OR: [{ ownerId: userId }, { members: { some: { userId } } }] }] } });

test("a closed account is locked for everyone, customers can still look, and it opens again", async () => {
  const { owner, staff, businessId, paid, unpaid, quote, receipt, reminder } = await setup();
  const access = () => Promise.all([opens(owner.id, workspaceAccess(owner.id, "owner")), opens(owner.id, workspaceAccess(owner.id, "manage")), opens(staff.id, workspaceAccess(staff.id, "read")), opens(staff.id, expenseRecordingAccess(staff.id))]);
  assert.deepEqual(await access(), [1, 1, 1, 1]);
  assert.equal((await getSharedInvoice(unpaid.publicToken))?.canTransfer, true);

  assert.deepEqual((await Promise.all([closeAccount(owner.id), closeAccount(owner.id)])).map(({ status }) => status).sort(), [200, 409]);
  assert.deepEqual(await access(), [0, 0, 0, 0]);
  assert.equal(await prisma.session.count({ where: { userId: owner.id } }), 0);
  assert.equal((await signIn(owner.email!)).state, "closed");
  assert.equal((await signInWithPassword(owner.email!, "not the password", "secret")).state, "invalid");
  assert.equal((await signIn(staff.email!)).state, "signedIn");

  const shared = await getSharedInvoice(unpaid.publicToken);
  assert.deepEqual([shared?.closed, shared?.canTransfer, shared?.seller.name], [true, false, "Ada Studio"]);
  assert.ok(await getPublicReceipt(paid.publicToken, receipt.id));
  assert.equal((await beginBankTransfer(unpaid.publicToken, "FULL_BALANCE")).status, 409);
  assert.equal((await acceptQuote(quote.publicToken)).status, 404);
  await queueDueReminders(new Date());
  await generateRecurringInvoices(new Date());
  assert.equal(await prisma.notification.count({ where: { reminderId: reminder.id } }), 0);
  assert.equal(await prisma.invoice.count({ where: { businessId, recurringId: { not: null } } }), 0);

  assert.equal((await listBusinesses({ search: owner.email!, page: 1 })).total, 0);
  const [row] = (await listAccounts({ closed: true, search: owner.email!, page: 1 })).rows;
  assert.deepEqual(row.businesses, ["Ada Studio"]);
  assert.ok((await countAccounts()).closed >= 1);

  await deleteClosedAccounts(new Date(Date.now() + 29 * day));
  assert.equal((await reopenAccount(owner.id)).status, 200);
  assert.equal((await reopenAccount(owner.id)).status, 409);
  assert.deepEqual(await access(), [1, 1, 1, 1]);
  assert.equal((await signIn(owner.email!)).state, "signedIn");
  await deleteClosedAccounts(new Date(Date.now() + 29 * day));
  assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: owner.id } })).deletedAt, null);
  // So that its reminder and monthly invoice don't turn up in another test.
  await closeAccount(owner.id);
});

test("after 30 days what is private goes, and sent invoices and receipts stay", async () => {
  const gone = await setup(), other = await setup();
  const { owner, staff, businessId, paid, unpaid, receipt } = gone;
  await prisma.businessMember.create({ data: { businessId: other.businessId, userId: owner.id, role: "ADMIN" } });
  await closeAccount(owner.id, daysAgo(31));
  const ran = await Promise.all([deleteClosedAccounts(new Date()), deleteClosedAccounts(new Date())]);
  assert.equal(ran.reduce((sum, { failed }) => sum + failed, 0), 0);
  assert.equal((await reopenAccount(owner.id)).status, 409);
  assert.equal((await signIn(owner.email!)).state, "invalid");
  assert.equal(await prisma.businessMember.count({ where: { userId: owner.id } }), 0);

  for (const { publicToken } of [paid, unpaid]) {
    const shared = await getSharedInvoice(publicToken);
    assert.deepEqual([shared?.seller.name, shared?.client.name, shared?.items[0].description, shared?.closed], ["Ada Studio", "Bello Foods", "Photos", true]);
  }
  assert.equal((await getPublicReceipt(paid.publicToken, receipt.id))?.invoice.seller.name, "Ada Studio");
  assert.deepEqual((await prisma.invoice.findMany({ where: { businessId }, select: { id: true } })).map(({ id }) => id).sort(), [paid.id, unpaid.id].sort());
  assert.deepEqual(await prisma.businessLogo.findMany({ where: { businessId }, select: { id: true } }), [{ id: gone.usedLogo }]);

  // Look for everything private in every table. What is printed on a sent invoice may stay there and on its receipt.
  const printed = [(await getSharedInvoice(paid.publicToken))!.seller].flatMap(({ address, taxId }) => [address!, taxId!]);
  const wanted = [owner.name!, owner.email!, owner.phone!, owner.image!, gone.client.email!, gone.client.phone!, gone.client.notes!, gone.unused.name, gone.expense.vendor, gone.reminder.recipient!, paid.notes!, gone.draft.notes!, "0123456789"];
  const tables = await prisma.$queryRaw<{ name: string }[]>`SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  for (const { name } of tables)
    for (const value of [...wanted.filter((one) => one !== "0123456789"), ...(["Invoice", "PaymentReceipt"].includes(name) ? [] : printed)]) {
      const [{ found }] = await prisma.$queryRawUnsafe<{ found: bigint }[]>(`SELECT count(*) AS found FROM "${name}" AS t WHERE t::text LIKE $1`, `%${value}%`);
      assert.equal(Number(found), 0, `${name} still holds ${value}`);
    }
  const bank = await prisma.paymentAccount.findMany({ where: { invoice: { businessId } }, select: { accountNumber: true, accountName: true } });
  assert.deepEqual(bank, [{ accountNumber: null, accountName: null }]);

  // The email can be used for a new account, and nobody else lost anything.
  await prisma.user.create({ data: { email: owner.email! } });
  assert.equal((await signIn(staff.email!)).state, "signedIn");
  assert.equal(await prisma.invoice.count({ where: { businessId: other.businessId } }), 6);
  assert.equal(await prisma.expense.count({ where: { businessId: other.businessId } }), 1);
  await closeAccount(other.owner.id);
});

test("an account that runs Majemu can't be closed", async () => {
  const before = process.env.ADMIN_EMAILS;
  const admin = await person();
  process.env.ADMIN_EMAILS = admin.email!;
  assert.equal((await closeAccount(admin.id)).status, 409);
  if (before === undefined) delete process.env.ADMIN_EMAILS;
  else process.env.ADMIN_EMAILS = before;
  assert.equal((await closeAccount("missing")).status, 404);
});
