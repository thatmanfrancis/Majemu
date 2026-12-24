import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InvoiceEditor } from "@/components/dash/invoice-editor";
import { InvoicePage } from "@/components/dash/invoice-page";
import { getChoices, getDocument } from "@/lib/dash/data";
import { openBusiness } from "@/lib/dash/session";

export const metadata: Metadata = { title: "Invoice" };

export default async function OneInvoicePage({ params, searchParams }: PageProps<"/desk/invoices/[id]">) {
  const { business, base, canManage } = await openBusiness();
  const invoice = await getDocument(business.id, (await params).id);
  if (!invoice) notFound();
  if (invoice.details.status === "DRAFT" && canManage) {
    return (
      <InvoiceEditor
        key={invoice.details.id}
        base={base}
        business={business}
        {...await getChoices(business.id)}
        type={invoice.details.type}
        draft={invoice.details}
        monthly={invoice.template}
      />
    );
  }
  return <InvoicePage invoice={invoice} base={base} canManage={canManage} seller={business} shared={(await searchParams).shared === "1"} />;
}
