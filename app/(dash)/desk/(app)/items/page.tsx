import type { Metadata } from "next";
import { Items } from "@/components/dash/items";
import { getChoices, getItemSales } from "@/lib/dash/data";
import { openBusiness } from "@/lib/dash/session";

export const metadata: Metadata = { title: "Items" };

export default async function ItemsPage() {
  const { business, base, canManage } = await openBusiness();
  const [{ items }, sold] = await Promise.all([getChoices(business.id), canManage ? getItemSales(business.id, business.currency) : []]);
  return <Items items={items.map((item) => ({ ...item, sold: sold.find(({ itemId }) => itemId === item.id) }))} base={base} canManage={canManage} currency={business.currency} usualTax={business.defaultVatPct} />;
}
