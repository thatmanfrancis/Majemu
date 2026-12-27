-- CreateTable
CREATE TABLE "CommunityIdea" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "visitorId" TEXT,
    "networkHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "publishedAt" TIMESTAMP(3),

    CONSTRAINT "CommunityIdea_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommunityCoin" (
    "visitorId" TEXT NOT NULL,
    "slot" INTEGER NOT NULL,
    "ideaId" TEXT NOT NULL,
    "networkHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CommunityCoin_pkey" PRIMARY KEY ("visitorId","slot")
);

-- CreateIndex
CREATE INDEX "CommunityIdea_visitorId_createdAt_idx" ON "CommunityIdea"("visitorId", "createdAt");

-- CreateIndex
CREATE INDEX "CommunityIdea_networkHash_createdAt_idx" ON "CommunityIdea"("networkHash", "createdAt");

-- CreateIndex
CREATE INDEX "CommunityCoin_ideaId_idx" ON "CommunityCoin"("ideaId");

-- CreateIndex
CREATE INDEX "CommunityCoin_networkHash_createdAt_idx" ON "CommunityCoin"("networkHash", "createdAt");

-- AddForeignKey
ALTER TABLE "CommunityCoin" ADD CONSTRAINT "CommunityCoin_ideaId_fkey" FOREIGN KEY ("ideaId") REFERENCES "CommunityIdea"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The ideas that the page already listed
INSERT INTO "CommunityIdea" ("id", "title", "publishedAt") VALUES
    ('invoices-on-whatsapp', 'Invoices on WhatsApp', '2026-12-26 18:00:00'),
    ('card-payments', 'Card payments', '2026-12-26 18:00:01'),
    ('pdf-downloads', 'PDF downloads', '2026-12-26 18:00:02'),
    ('other-currencies', 'Other currencies', '2026-12-26 18:00:03');
