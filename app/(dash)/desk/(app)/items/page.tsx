import type { Metadata } from "next";
import { Items } from "@/components/dash/items";
import { getChoices } from "@/lib/dash/data";
import { openBusiness } from "@/lib/dash/session";

export const metadata: Metadata = { title: "Items" };

export default async function ItemsPage() {
  const { business, base, canManage } = await openBusiness();
  const { items } = await getChoices(business.id);
  return <Items items={items} base={base} canManage={canManage} currency={business.currency} usualTax={business.defaultVatPct} />;
}
