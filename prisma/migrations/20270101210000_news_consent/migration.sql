-- AlterTable
ALTER TABLE "WaitlistEntry" ADD COLUMN     "newsOk" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Campaign" ADD COLUMN     "aboutLaunch" BOOLEAN NOT NULL DEFAULT true;

