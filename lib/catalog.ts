import type { Item } from "@prisma/client";

export function serializeItem(item: Item) {
  return { ...item, unitPrice: item.unitPrice.toString(), taxPct: item.taxPct.toString() };
}
