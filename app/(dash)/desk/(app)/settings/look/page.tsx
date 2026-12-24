import type { Metadata } from "next";
import { Look } from "@/components/dash/look";
import { openBusiness } from "@/lib/dash/session";

export const metadata: Metadata = { title: "Invoice look" };

export default async function LookPage() {
  const { business, base } = await openBusiness("manage");
  return (
    <Look
      key={JSON.stringify(business.look)}
      endpoint={`${base}/invoice-style`}
      seller={{ name: business.name, address: business.address }}
      look={business.look}
    />
  );
}
