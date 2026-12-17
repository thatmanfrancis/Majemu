ALTER TABLE "EmailVerificationToken" ADD COLUMN "failedAttempts" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "EmailVerificationToken" ADD CONSTRAINT "EmailVerificationToken_failed_attempts_range"
  CHECK ("failedAttempts" BETWEEN 0 AND 5);
