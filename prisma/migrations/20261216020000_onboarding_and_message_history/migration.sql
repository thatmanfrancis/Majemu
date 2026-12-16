-- CreateEnum
CREATE TYPE "WorkspaceType" AS ENUM ('FREELANCER', 'ORGANIZATION');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "emailVerifiedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Business" ADD COLUMN     "onboardingCompletedAt" TIMESTAMP(3),
ADD COLUMN     "workspaceType" "WorkspaceType";

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "issuedSnapshot" JSONB;

-- CreateTable
CREATE TABLE "EmailVerificationToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "tokenHash" CHAR(64) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),

    CONSTRAINT "EmailVerificationToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InvoiceMessageEdit" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "previousMessage" VARCHAR(500),
    "editedById" TEXT NOT NULL,
    "editedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InvoiceMessageEdit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EmailVerificationToken_tokenHash_key" ON "EmailVerificationToken"("tokenHash");

-- CreateIndex
CREATE INDEX "EmailVerificationToken_userId_expiresAt_idx" ON "EmailVerificationToken"("userId", "expiresAt");

-- CreateIndex
CREATE INDEX "EmailVerificationToken_expiresAt_idx" ON "EmailVerificationToken"("expiresAt");

-- CreateIndex
CREATE INDEX "InvoiceMessageEdit_editedById_idx" ON "InvoiceMessageEdit"("editedById");

-- CreateIndex
CREATE UNIQUE INDEX "InvoiceMessageEdit_invoiceId_revision_key" ON "InvoiceMessageEdit"("invoiceId", "revision");

-- AddForeignKey
ALTER TABLE "EmailVerificationToken" ADD CONSTRAINT "EmailVerificationToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceMessageEdit" ADD CONSTRAINT "InvoiceMessageEdit_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceMessageEdit" ADD CONSTRAINT "InvoiceMessageEdit_editedById_fkey" FOREIGN KEY ("editedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "EmailVerificationToken" ADD CONSTRAINT "EmailVerificationToken_valid_lifetime"
  CHECK ("expiresAt" > "createdAt" AND ("consumedAt" IS NULL OR ("consumedAt" >= "createdAt" AND "consumedAt" < "expiresAt")));
ALTER TABLE "EmailVerificationToken" ADD CONSTRAINT "EmailVerificationToken_sha256_hex"
  CHECK ("tokenHash" ~ '^[0-9a-f]{64}$');
ALTER TABLE "Business" ADD CONSTRAINT "Business_completed_onboarding_type"
  CHECK ("onboardingCompletedAt" IS NULL OR "workspaceType" IS NOT NULL);
ALTER TABLE "InvoiceMessageEdit" ADD CONSTRAINT "InvoiceMessageEdit_positive_revision"
  CHECK ("revision" > 0);
