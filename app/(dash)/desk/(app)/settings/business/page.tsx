import type { Metadata } from "next";
import { BusinessForm } from "@/components/dash/business-form";
import { PageHead } from "@/components/dash/kit";
import { openBusiness } from "@/lib/dash/session";

export const metadata: Metadata = { title: "Business details" };

export default async function BusinessPage() {
  const { business } = await openBusiness("manage");
  return (
    <>
      <PageHead
        title="Business details"
        lead="Changes show on new invoices. Ones you’ve sent stay as they were."
        back={{ name: "Settings", href: "/desk/settings" }}
      />
      {/* The logo that new invoices show, wherever it was set. */}
      <BusinessForm key={business.look.logoUrl} business={{ ...business, logoUrl: business.look.logoUrl }} />
    </>
  );
}
