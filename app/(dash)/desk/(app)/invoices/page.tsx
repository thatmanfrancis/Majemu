import type { Metadata } from "next";
import { InvoiceList } from "@/components/dash/invoice-list";
import { getInvoiceFigures, listDocuments } from "@/lib/dash/data";
import { openBusiness } from "@/lib/dash/session";

export const metadata: Metadata = { title: "Invoices" };

export default async function InvoicesPage({ searchParams }: PageProps<"/desk/invoices">) {
  const { business, canManage } = await openBusiness();
  const [rows, figures, { show }] = await Promise.all([listDocuments(business.id, "INVOICE"), getInvoiceFigures(business.id, business.currency), searchParams]);
  return <InvoiceList rows={rows} figures={figures} currency={business.currency} canManage={canManage} show={show} />;
}
