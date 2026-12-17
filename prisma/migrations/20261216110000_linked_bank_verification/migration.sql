ALTER TYPE "Confirmation" ADD VALUE 'BANK_FEED';

ALTER TABLE "Business" ADD COLUMN "monoAccountId" TEXT;
CREATE UNIQUE INDEX "Business_monoAccountId_key" ON "Business"("monoAccountId");
ALTER TABLE "PaymentAccount"
  ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "bankCheckedAt" TIMESTAMP(3);
CREATE INDEX "PaymentAccount_checkoutState_bankCheckedAt_idx" ON "PaymentAccount"("checkoutState", "bankCheckedAt");
