import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

const cache = globalThis as typeof globalThis & { invoiceDb?: PrismaClient };

export function getDb(): PrismaClient {
  if (cache.invoiceDb) return cache.invoiceDb;

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required");

  const adapter = new PrismaPg({ connectionString });
  cache.invoiceDb = new PrismaClient({ adapter });
  return cache.invoiceDb;
}
