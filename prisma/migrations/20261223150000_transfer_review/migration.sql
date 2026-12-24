ALTER TYPE "CheckoutState" ADD VALUE 'REVIEW';

ALTER TABLE "PaymentAccount"
  ADD COLUMN "heldTransactionId" TEXT,
  ADD COLUMN "heldPaidAt" TIMESTAMP(3);
ALTER TABLE "Payment" ADD COLUMN "declaredSeparate" BOOLEAN NOT NULL DEFAULT false;
