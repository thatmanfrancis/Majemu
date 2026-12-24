import type { Metadata } from "next";
import { Clients } from "@/components/dash/clients";
import { openBusiness } from "@/lib/dash/session";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Clients" };

export default async function ClientsPage({ searchParams }: PageProps<"/desk/clients">) {
  const { business, base, canManage } = await openBusiness();
  const clients = await prisma.client.findMany({ where: { businessId: business.id }, orderBy: [{ name: "asc" }, { id: "asc" }] });
  return <Clients clients={clients} base={base} canManage={canManage} adding={canManage && (await searchParams).add === "1"} />;
}
