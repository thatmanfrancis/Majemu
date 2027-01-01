-- CreateEnum
CREATE TYPE "CampaignAudience" AS ENUM ('WAITLIST', 'ACCOUNTS', 'EVERYONE');

-- CreateEnum
CREATE TYPE "CampaignStatus" AS ENUM ('DRAFT', 'SENDING', 'PAUSED', 'SENT');

-- AlterTable
ALTER TABLE "Settings" ADD COLUMN     "address" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "campaignEmailsADay" INTEGER NOT NULL DEFAULT 40,
ADD COLUMN     "invoiceEmailsADay" INTEGER NOT NULL DEFAULT 50,
ADD COLUMN     "legalName" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "registration" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "JobRun" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "ranAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "JobRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Campaign" (
    "id" TEXT NOT NULL,
    "subject" TEXT NOT NULL DEFAULT '',
    "body" TEXT NOT NULL DEFAULT '',
    "pictureId" TEXT,
    "audience" "CampaignAudience" NOT NULL DEFAULT 'WAITLIST',
    "status" "CampaignStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "Campaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampaignEmail" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "waitlistEntryId" TEXT,
    "userId" TEXT,
    "status" "DeliveryStatus" NOT NULL DEFAULT 'PENDING',
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),

    CONSTRAINT "CampaignEmail_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailPicture" (
    "id" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "bytes" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailPicture_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailOptOut" (
    "email" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailOptOut_pkey" PRIMARY KEY ("email")
);

-- CreateIndex
CREATE INDEX "Campaign_status_idx" ON "Campaign"("status");

-- CreateIndex
CREATE INDEX "CampaignEmail_waitlistEntryId_idx" ON "CampaignEmail"("waitlistEntryId");

-- CreateIndex
CREATE INDEX "CampaignEmail_userId_idx" ON "CampaignEmail"("userId");

-- CreateIndex
CREATE INDEX "CampaignEmail_status_nextAttemptAt_idx" ON "CampaignEmail"("status", "nextAttemptAt");

-- CreateIndex
CREATE INDEX "CampaignEmail_sentAt_idx" ON "CampaignEmail"("sentAt");

-- CreateIndex
CREATE UNIQUE INDEX "CampaignEmail_campaignId_waitlistEntryId_key" ON "CampaignEmail"("campaignId", "waitlistEntryId");

-- CreateIndex
CREATE UNIQUE INDEX "CampaignEmail_campaignId_userId_key" ON "CampaignEmail"("campaignId", "userId");

-- AddForeignKey
ALTER TABLE "Campaign" ADD CONSTRAINT "Campaign_pictureId_fkey" FOREIGN KEY ("pictureId") REFERENCES "EmailPicture"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignEmail" ADD CONSTRAINT "CampaignEmail_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignEmail" ADD CONSTRAINT "CampaignEmail_waitlistEntryId_fkey" FOREIGN KEY ("waitlistEntryId") REFERENCES "WaitlistEntry"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignEmail" ADD CONSTRAINT "CampaignEmail_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

