ALTER TYPE "CheckoutState" ADD VALUE 'REPORTED';
ALTER TYPE "CheckoutState" ADD VALUE 'CONFIRMED';
ALTER TABLE "Business" ADD COLUMN "bankTransferDetails" JSONB;
ALTER TABLE "Invoice" ADD COLUMN "bankTransferDetails" JSONB;
ALTER TABLE "Payment" ADD COLUMN "bankCreditKey" TEXT;
CREATE UNIQUE INDEX "Payment_bankCreditKey_key" ON "Payment"("bankCreditKey");
