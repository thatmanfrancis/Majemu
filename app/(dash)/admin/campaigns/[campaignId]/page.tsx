import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Composer, Progress } from "@/components/admin/campaign";
import { Top } from "@/components/admin/list-parts";
import { readTimer } from "@/lib/admin/connections";
import { getCampaign } from "@/lib/admin/data";
import { requireAdmin } from "@/lib/admin/session";
import { countReaders } from "@/lib/campaigns";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Campaign" };

/** /admin/campaigns/new is an empty one. It gets an address of its own once something is written. */
export default async function CampaignPage({ params }: PageProps<"/admin/campaigns/[campaignId]">) {
  const admin = await requireAdmin();
  const { campaignId } = await params;
  const [campaign, { campaignEmailsADay, address }] = await Promise.all([campaignId === "new" ? null : getCampaign(campaignId), getSettings()]);
  if (!campaign && campaignId !== "new") notFound();
  const top = <Top trail={[{ name: "Campaigns", href: "/admin/campaigns" }, { name: !campaign ? "New" : campaign.subject || "Draft" }]} />;
  if (campaign && campaign.status !== "DRAFT")
    return (
      <>
        {top}
        <Progress campaign={campaign} aDay={campaignEmailsADay} address={address} late={!(await readTimer()).working} />
      </>
    );
  const count = async (aboutLaunch: boolean) => {
    const [WAITLIST, ACCOUNTS, EVERYONE] = await Promise.all([countReaders("WAITLIST", aboutLaunch), countReaders("ACCOUNTS", aboutLaunch), countReaders("EVERYONE", aboutLaunch)]);
    return { WAITLIST, ACCOUNTS, EVERYONE };
  };
  const [launch, news] = await Promise.all([count(true), count(false)]);
  return (
    <>
      {top}
      <Composer campaign={campaign} sizes={{ launch, news }} aDay={campaignEmailsADay} address={address} email={admin.email} />
    </>
  );
}
