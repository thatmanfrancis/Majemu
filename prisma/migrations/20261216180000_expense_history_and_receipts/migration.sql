CREATE TYPE "ExpenseEventType" AS ENUM ('CREATED', 'UPDATED', 'VOIDED');
ALTER TABLE "Expense" ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "ExpenseEvent" (
  "id" TEXT PRIMARY KEY,
  "expenseId" TEXT NOT NULL REFERENCES "Expense"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "actorId" TEXT REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "type" "ExpenseEventType" NOT NULL,
  "before" JSONB,
  "after" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "ExpenseEvent_expenseId_createdAt_id_idx" ON "ExpenseEvent"("expenseId", "createdAt", "id");

INSERT INTO "ExpenseEvent" ("id", "expenseId", "actorId", "type", "createdAt")
SELECT 'created_' || id, id, "recordedById", 'CREATED', "createdAt" FROM "Expense";
INSERT INTO "ExpenseEvent" ("id", "expenseId", "actorId", "type", "createdAt")
SELECT 'voided_' || id, id, "voidedById", 'VOIDED', "voidedAt" FROM "Expense" WHERE "voidedAt" IS NOT NULL;

CREATE TABLE "ExpenseReceipt" (
  "expenseId" TEXT PRIMARY KEY REFERENCES "Expense"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "contentType" TEXT NOT NULL,
  "size" INTEGER NOT NULL CHECK ("size" BETWEEN 1 AND 5242880),
  "bytes" BYTEA NOT NULL CHECK (octet_length("bytes") = "size")
);
