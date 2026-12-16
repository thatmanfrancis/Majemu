-- CreateEnum
CREATE TYPE "ClientDeliveryChannel" AS ENUM ('EMAIL', 'WHATSAPP');

-- CreateEnum
CREATE TYPE "CheckoutScope" AS ENUM ('NEXT_INSTALLMENT', 'FULL_BALANCE');

-- CreateEnum
CREATE TYPE "RefundStatus" AS ENUM ('PENDING', 'SUCCEEDED', 'FAILED');

-- AlterEnum
ALTER TYPE "DeliveryStatus" ADD VALUE 'CANCELED';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "InvoiceEventType" ADD VALUE 'INSTALLMENT_RELEASED';
ALTER TYPE "InvoiceEventType" ADD VALUE 'REFUNDED';

-- AlterTable
ALTER TABLE "Client" ADD COLUMN     "whatsappNumber" TEXT,
ADD COLUMN     "whatsappOptedInAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "message" VARCHAR(500),
ADD COLUMN     "notifyOnFirstView" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "receiptChannels" "ClientDeliveryChannel"[] DEFAULT ARRAY[]::"ClientDeliveryChannel"[],
ADD COLUMN     "recurringDate" DATE,
ADD COLUMN     "recurringId" TEXT,
ADD COLUMN     "terms" TEXT;

-- AlterTable
ALTER TABLE "PaymentAccount" ADD COLUMN     "checkoutScope" "CheckoutScope",
ADD COLUMN     "installmentId" TEXT;

-- AlterTable
ALTER TABLE "Reminder" ADD COLUMN     "installmentId" TEXT,
ADD COLUMN     "recipient" TEXT;

-- AlterTable
ALTER TABLE "Notification" ADD COLUMN     "deduplicationKey" TEXT,
ADD COLUMN     "invoiceId" TEXT,
ADD COLUMN     "recipient" TEXT;

-- CreateTable
CREATE TABLE "InvoiceInstallment" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "amount" BIGINT NOT NULL,
    "dueDate" DATE,
    "requiresRelease" BOOLEAN NOT NULL DEFAULT false,
    "releasedAt" TIMESTAMP(3),

    CONSTRAINT "InvoiceInstallment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentAllocation" (
    "invoiceId" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "installmentId" TEXT NOT NULL,
    "amount" BIGINT NOT NULL,

    CONSTRAINT "PaymentAllocation_pkey" PRIMARY KEY ("paymentId","installmentId")
);

-- CreateTable
CREATE TABLE "PaymentReceipt" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "balanceAfter" BIGINT NOT NULL,
    "termsSnapshot" TEXT,
    "invoiceSnapshot" JSONB NOT NULL,

    CONSTRAINT "PaymentReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentRefund" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "amount" BIGINT NOT NULL,
    "status" "RefundStatus" NOT NULL DEFAULT 'PENDING',
    "provider" TEXT,
    "providerRef" TEXT,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "PaymentRefund_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecurringInvoice" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "nextIssueDate" DATE NOT NULL,
    "anchorDay" INTEGER NOT NULL,
    "paused" BOOLEAN NOT NULL DEFAULT false,
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "RecurringInvoice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "InvoiceInstallment_invoiceId_position_key" ON "InvoiceInstallment"("invoiceId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "InvoiceInstallment_invoiceId_id_key" ON "InvoiceInstallment"("invoiceId", "id");

-- CreateIndex
CREATE INDEX "PaymentAllocation_invoiceId_installmentId_idx" ON "PaymentAllocation"("invoiceId", "installmentId");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentReceipt_paymentId_key" ON "PaymentReceipt"("paymentId");

-- CreateIndex
CREATE INDEX "PaymentRefund_paymentId_status_idx" ON "PaymentRefund"("paymentId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentRefund_provider_providerRef_key" ON "PaymentRefund"("provider", "providerRef");

-- CreateIndex
CREATE INDEX "RecurringInvoice_paused_endedAt_nextIssueDate_idx" ON "RecurringInvoice"("paused", "endedAt", "nextIssueDate");

-- CreateIndex
CREATE UNIQUE INDEX "RecurringInvoice_businessId_templateId_key" ON "RecurringInvoice"("businessId", "templateId");

-- CreateIndex
CREATE UNIQUE INDEX "RecurringInvoice_businessId_id_key" ON "RecurringInvoice"("businessId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_recurringId_recurringDate_key" ON "Invoice"("recurringId", "recurringDate");

-- CreateIndex
CREATE INDEX "PaymentAccount_invoiceId_installmentId_idx" ON "PaymentAccount"("invoiceId", "installmentId");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_invoiceId_id_key" ON "Payment"("invoiceId", "id");

-- CreateIndex
CREATE INDEX "Reminder_invoiceId_installmentId_idx" ON "Reminder"("invoiceId", "installmentId");

-- CreateIndex
CREATE UNIQUE INDEX "Notification_deduplicationKey_key" ON "Notification"("deduplicationKey");

-- CreateIndex
CREATE INDEX "Notification_businessId_invoiceId_idx" ON "Notification"("businessId", "invoiceId");

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_businessId_recurringId_fkey" FOREIGN KEY ("businessId", "recurringId") REFERENCES "RecurringInvoice"("businessId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentAccount" ADD CONSTRAINT "PaymentAccount_invoiceId_installmentId_fkey" FOREIGN KEY ("invoiceId", "installmentId") REFERENCES "InvoiceInstallment"("invoiceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reminder" ADD CONSTRAINT "Reminder_invoiceId_installmentId_fkey" FOREIGN KEY ("invoiceId", "installmentId") REFERENCES "InvoiceInstallment"("invoiceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_businessId_invoiceId_fkey" FOREIGN KEY ("businessId", "invoiceId") REFERENCES "Invoice"("businessId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceInstallment" ADD CONSTRAINT "InvoiceInstallment_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentAllocation" ADD CONSTRAINT "PaymentAllocation_invoiceId_paymentId_fkey" FOREIGN KEY ("invoiceId", "paymentId") REFERENCES "Payment"("invoiceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentAllocation" ADD CONSTRAINT "PaymentAllocation_invoiceId_installmentId_fkey" FOREIGN KEY ("invoiceId", "installmentId") REFERENCES "InvoiceInstallment"("invoiceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentReceipt" ADD CONSTRAINT "PaymentReceipt_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentRefund" ADD CONSTRAINT "PaymentRefund_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecurringInvoice" ADD CONSTRAINT "RecurringInvoice_businessId_templateId_fkey" FOREIGN KEY ("businessId", "templateId") REFERENCES "Invoice"("businessId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Validate values within each row. Cross-row totals are enforced by the application transaction.
ALTER TABLE "InvoiceInstallment" ADD CONSTRAINT "InvoiceInstallment_positive_values"
  CHECK ("position" > 0 AND "amount" > 0);
ALTER TABLE "PaymentAllocation" ADD CONSTRAINT "PaymentAllocation_positive_amount"
  CHECK ("amount" > 0);
ALTER TABLE "PaymentReceipt" ADD CONSTRAINT "PaymentReceipt_nonnegative_balance"
  CHECK ("balanceAfter" >= 0);
ALTER TABLE "PaymentRefund" ADD CONSTRAINT "PaymentRefund_positive_amount"
  CHECK ("amount" > 0);
ALTER TABLE "RecurringInvoice" ADD CONSTRAINT "RecurringInvoice_valid_anchor"
  CHECK ("anchorDay" BETWEEN 1 AND 31);
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_recurring_occurrence"
  CHECK (("recurringId" IS NULL) = ("recurringDate" IS NULL));
ALTER TABLE "PaymentAccount" ADD CONSTRAINT "PaymentAccount_checkout_installment"
  CHECK (("checkoutScope" IS NOT DISTINCT FROM 'NEXT_INSTALLMENT'::"CheckoutScope") = ("installmentId" IS NOT NULL));

