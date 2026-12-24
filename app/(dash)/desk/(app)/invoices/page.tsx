import type { Metadata } from "next";
import { InvoiceList } from "@/components/dash/invoice-list";
import { listDocuments } from "@/lib/dash/data";
import { openBusiness } from "@/lib/dash/session";

export const metadata: Metadata = { title: "Invoices" };

export default async function InvoicesPage() {
  const { business, canManage } = await openBusiness();
  return <InvoiceList rows={await listDocuments(business.id, "INVOICE")} currency={business.currency} canManage={canManage} />;
}
