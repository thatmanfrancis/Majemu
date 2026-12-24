import type { Metadata } from "next";
import { Monthly } from "@/components/dash/monthly";
import { listMonthly } from "@/lib/dash/data";
import { openBusiness } from "@/lib/dash/session";

export const metadata: Metadata = { title: "Monthly invoices" };

export default async function MonthlyPage({ searchParams }: PageProps<"/desk/monthly">) {
  const { business, base } = await openBusiness("manage");
  const { draft } = await searchParams;
  return <Monthly {...await listMonthly(business.id)} base={base} draft={typeof draft === "string" ? draft : undefined} />;
}
