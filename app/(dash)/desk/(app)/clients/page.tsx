import type { Metadata } from "next";
import { Clients } from "@/components/dash/clients";
import { getClients } from "@/lib/dash/data";
import { openBusiness } from "@/lib/dash/session";

export const metadata: Metadata = { title: "Clients" };

export default async function ClientsPage({ searchParams }: PageProps<"/desk/clients">) {
  const { business, base, canManage } = await openBusiness();
  const [{ clients, owed }, { add }] = await Promise.all([getClients(business.id, business.currency, canManage), searchParams]);
  const adding = canManage && add === "1";
  return <Clients key={String(adding)} clients={clients} owed={owed} currency={business.currency} base={base} canManage={canManage} adding={adding} />;
}
