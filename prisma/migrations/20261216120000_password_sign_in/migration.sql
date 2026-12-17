CREATE TABLE "PasswordSignInAttempt" (
  "key" CHAR(64) NOT NULL,
  "windowStartsAt" TIMESTAMP(3) NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "PasswordSignInAttempt_pkey" PRIMARY KEY ("key", "windowStartsAt"),
  CONSTRAINT "PasswordSignInAttempt_nonnegative_attempts" CHECK ("attempts" >= 0)
);

CREATE INDEX "PasswordSignInAttempt_windowStartsAt_idx" ON "PasswordSignInAttempt"("windowStartsAt");
