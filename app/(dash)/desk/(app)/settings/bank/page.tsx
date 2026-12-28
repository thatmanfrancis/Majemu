import type { Metadata } from "next";
import { Bank } from "@/components/dash/bank";
import { openBusiness } from "@/lib/dash/session";
import { prisma } from "@/lib/prisma";
import { bankTransferDetailsSchema } from "@/validations/bank-transfer";

export const metadata: Metadata = { title: "Bank account" };

export default async function BankPage() {
  const { user, business, base } = await openBusiness("owner");
  const { bankTransferDetails, monoAccountId, monoPendingAccountId } = await prisma.business.findUniqueOrThrow({
    where: { id: business.id },
    select: { bankTransferDetails: true, monoAccountId: true, monoPendingAccountId: true },
  });
  const bank = bankTransferDetailsSchema.safeParse(bankTransferDetails).data;
  return (
    <Bank
      key={JSON.stringify(bank)}
      endpoint={`${base}/bank-transfer`}
      customer={{ name: user.name, email: user.email }}
      bank={bank}
      connected={Boolean(monoAccountId)}
      pending={Boolean(monoPendingAccountId)}
      monoKey={process.env.MONO_SECRET_KEY ? process.env.NEXT_PUBLIC_MONO_PUBLIC_KEY : undefined}
    />
  );
}
