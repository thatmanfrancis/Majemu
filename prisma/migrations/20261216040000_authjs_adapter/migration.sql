BEGIN;

ALTER TABLE "User"
  ALTER COLUMN "name" DROP NOT NULL,
  ALTER COLUMN "email" DROP NOT NULL,
  ADD COLUMN "image" TEXT;

ALTER TABLE "SocialAccount" RENAME TO "Account";
ALTER TABLE "Account" RENAME COLUMN "providerSubject" TO "providerAccountId";
ALTER TABLE "Account" ALTER COLUMN "provider" TYPE TEXT USING lower("provider"::TEXT);
ALTER TABLE "Account" ADD COLUMN "type" TEXT;
UPDATE "Account" SET "type" = 'oidc';
ALTER TABLE "Account" ALTER COLUMN "type" SET NOT NULL;
ALTER TABLE "Account"
  ADD COLUMN "refresh_token" TEXT,
  ADD COLUMN "access_token" TEXT,
  ADD COLUMN "expires_at" INTEGER,
  ADD COLUMN "token_type" TEXT,
  ADD COLUMN "scope" TEXT,
  ADD COLUMN "id_token" TEXT,
  ADD COLUMN "session_state" TEXT;
ALTER TABLE "Account" RENAME CONSTRAINT "SocialAccount_pkey" TO "Account_pkey";
ALTER TABLE "Account" RENAME CONSTRAINT "SocialAccount_userId_fkey" TO "Account_userId_fkey";
ALTER INDEX "SocialAccount_provider_providerSubject_key" RENAME TO "Account_provider_providerAccountId_key";
ALTER INDEX "SocialAccount_userId_idx" RENAME TO "Account_userId_idx";
DROP TYPE "SocialLoginProvider";

CREATE TABLE "Session" (
  "id" TEXT NOT NULL,
  "sessionToken" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "expires" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Session_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Session_sessionToken_key" ON "Session"("sessionToken");
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

CREATE TABLE "VerificationToken" (
  "identifier" TEXT NOT NULL,
  "token" TEXT NOT NULL,
  "expires" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX "VerificationToken_identifier_token_key" ON "VerificationToken"("identifier", "token");

COMMIT;
