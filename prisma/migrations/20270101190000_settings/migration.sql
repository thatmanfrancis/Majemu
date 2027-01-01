-- CreateEnum
CREATE TYPE "RepliesTo" AS ENUM ('MAJEMU', 'BUSINESS');

-- CreateTable
CREATE TABLE "Settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "repliesTo" "RepliesTo" NOT NULL,
    "contactEmail" TEXT NOT NULL,
    "senderName" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Settings_pkey" PRIMARY KEY ("id")
);
