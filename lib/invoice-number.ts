import "server-only";
import type { Prisma } from "@prisma/client";

export async function nextDocumentNumber(tx: Prisma.TransactionClient, type: "INVOICE" | "QUOTE") {
  // PostgreSQL sequences allocate each value once even when separate workspaces save concurrently.
  const [row] = await tx.$queryRaw<{ sequence: bigint }[]>`SELECT nextval('"InvoiceDocumentNumber_seq"') AS sequence`;
  const prefix = type === "QUOTE" ? "QUO" : "INV";
  return `MJM-${prefix}-${row.sequence.toString().padStart(6, "0")}`;
}
