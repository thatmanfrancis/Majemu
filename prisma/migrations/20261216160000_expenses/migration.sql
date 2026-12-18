ALTER TABLE "BusinessMember" ADD COLUMN "canRecordExpenses" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "Expense" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "businessId" TEXT NOT NULL REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "invoiceId" TEXT,
  "recordedById" TEXT REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "voidedById" TEXT REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "amount" BIGINT NOT NULL CHECK ("amount" > 0),
  "currency" CHAR(3) NOT NULL,
  "incurredOn" DATE NOT NULL,
  "vendor" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "voidedAt" TIMESTAMP(3),
  CONSTRAINT "Expense_businessId_invoiceId_fkey" FOREIGN KEY ("businessId", "invoiceId")
    REFERENCES "Invoice"("businessId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "Expense_businessId_incurredOn_idx" ON "Expense"("businessId", "incurredOn");
CREATE INDEX "Expense_businessId_invoiceId_idx" ON "Expense"("businessId", "invoiceId");
