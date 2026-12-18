ALTER TABLE "Expense" ADD COLUMN "requestKey" VARCHAR(128), ADD COLUMN "requestHash" CHAR(64);
CREATE UNIQUE INDEX "Expense_businessId_recordedById_requestKey_key" ON "Expense"("businessId", "recordedById", "requestKey");
