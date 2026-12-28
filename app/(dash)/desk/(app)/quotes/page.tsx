import type { Metadata } from "next";
import { QuoteList } from "@/components/dash/quote-list";
import { listQuotes } from "@/lib/dash/data";
import { openBusiness } from "@/lib/dash/session";

export const metadata: Metadata = { title: "Quotes" };

export default async function QuotesPage() {
  const { business, canManage } = await openBusiness();
  return <QuoteList rows={await listQuotes(business.id)} currency={business.currency} canManage={canManage} />;
}
