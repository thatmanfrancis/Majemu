import type { Metadata } from "next";
import { InvoiceEditor } from "@/components/dash/invoice-editor";
import { getChoices, getDocument } from "@/lib/dash/data";
import { openBusiness } from "@/lib/dash/session";

export const metadata: Metadata = { title: "New invoice" };

/** An empty invoice, or a copy of another one with ?from. A quote that was agreed becomes an invoice this way. */
export default async function NewInvoicePage({ searchParams }: PageProps<"/desk/invoices/new">) {
  const { business, base } = await openBusiness("manage");
  const { from, type, client } = await searchParams;
  const [choices, source] = await Promise.all([getChoices(business.id), typeof from === "string" ? getDocument(business.id, from) : null]);
  return (
    <InvoiceEditor
      key={`${type}-${from}`}
      base={base}
      business={business}
      {...choices}
      type={type === "quote" ? "QUOTE" : "INVOICE"}
      draft={source?.details}
      copy
      clientId={typeof client === "string" ? client : undefined}
    />
  );
}
