CREATE TYPE "CheckoutState" AS ENUM ('INITIALIZING', 'READY', 'CLOSED');

ALTER TABLE "PaymentAccount"
  ADD COLUMN "checkoutState" "CheckoutState",
  ADD COLUMN "checkoutUrl" TEXT,
  ADD COLUMN "checkoutEmail" TEXT;

CREATE UNIQUE INDEX "PaymentAccount_active_checkout_key"
  ON "PaymentAccount"("invoiceId")
  WHERE "provider" = 'PAYSTACK' AND "checkoutState" IN ('INITIALIZING', 'READY');

ALTER TABLE "Payment"
  ADD COLUMN "manualRequestId" UUID,
  ADD COLUMN "recordedById" TEXT;

CREATE UNIQUE INDEX "Payment_invoiceId_manualRequestId_key"
  ON "Payment"("invoiceId", "manualRequestId");

ALTER TABLE "Payment" ADD CONSTRAINT "Payment_recordedById_fkey"
  FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
