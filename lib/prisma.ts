import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

const cache = globalThis as typeof globalThis & { invoicePrisma?: PrismaClient };

function createPrismaClient() {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
  return new PrismaClient({ adapter });
}

// Reuse the client and connection pool across development hot reloads.
export const prisma = cache.invoicePrisma ?? createPrismaClient();
if (process.env.NODE_ENV !== "production") cache.invoicePrisma = prisma;
