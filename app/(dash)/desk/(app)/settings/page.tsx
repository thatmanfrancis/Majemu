import type { Metadata } from "next";
import Link from "next/link";
import { BankCard } from "@/components/dash/bank";
import { PageHead } from "@/components/dash/kit";
import { Icon } from "@/components/dash/icons";
import { Paper, sampleInvoice } from "@/components/dash/paper";
import { initials } from "@/lib/dash/display";
import { openBusiness } from "@/lib/dash/session";
import { prisma } from "@/lib/prisma";
import { bankTransferDetailsSchema } from "@/validations/bank-transfer";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { business } = await openBusiness("manage");
  const { bankTransferDetails, monoAccountId, owner, members } = await prisma.business.findUniqueOrThrow({
    where: { id: business.id },
    select: {
      bankTransferDetails: true,
      monoAccountId: true,
      owner: { select: { name: true, email: true } },
      members: { take: 4, orderBy: { userId: "asc" }, select: { userId: true, user: { select: { name: true, email: true } } } },
    },
  });
  const bank = bankTransferDetailsSchema.safeParse(bankTransferDetails).data;
  const name = (person: { name: string | null; email: string | null }) => initials(person.name ?? person.email ?? "?");
  return (
    <>
      <PageHead title="Settings" />
      <div className="cards wide">
        {/* The API only lets the owner see or change where the money goes. */}
        {business.role === "OWNER" && (
          <Link className="card" href="/desk/settings/bank">
            <div>
              <h2>Bank account</h2>
              <p className="soft">Where clients send your money</p>
            </div>
            <div className="last" style={{ width: "100%" }}>
              <BankCard bank={bank} connected={Boolean(monoAccountId)} small />
            </div>
          </Link>
        )}
        <Link className="card cut" href="/desk/settings/look">
          <div>
            <h2>Invoice look</h2>
            <p className="soft">Your layout, colour and logo</p>
          </div>
          <div className="peek last" aria-hidden="true">
            <Paper invoice={sampleInvoice(business)} style={business.look} />
          </div>
        </Link>
        <Link className="card" href="/desk/settings/team">
          <div>
            <h2>Team</h2>
            <p className="soft">Who can see and do what</p>
          </div>
          <div className="row last">
            <span className="initials large black">{name(owner)}</span>
            {members.map(({ userId, user }) => (
              <span className="initials large" key={userId}>
                {name(user)}
              </span>
            ))}
            {business.role === "OWNER" && (
              <span className="initials large" style={{ background: "#fff" }}>
                <Icon name="plus" />
              </span>
            )}
          </div>
        </Link>
        <Link className="card" href="/desk/settings/business">
          <div>
            <h2>Business details</h2>
            <p className="soft">The name and address on every invoice</p>
          </div>
          <div className="last">
            <b>{business.name}</b>
            <small>{business.address}</small>
          </div>
        </Link>
      </div>
    </>
  );
}
