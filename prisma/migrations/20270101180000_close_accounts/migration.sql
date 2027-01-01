-- AlterTable
ALTER TABLE "User" ADD COLUMN "closedAt" TIMESTAMP(3),
ADD COLUMN "deletedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "User_closedAt_idx" ON "User"("closedAt");
