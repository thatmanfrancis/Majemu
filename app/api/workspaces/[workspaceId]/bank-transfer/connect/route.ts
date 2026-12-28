import { Prisma } from "@prisma/client";
import { z } from "zod";
import { sameBank } from "@/lib/banks";
import { linkMonoAccount, readMonoAccount } from "@/lib/mono";
import { prisma } from "@/lib/prisma";
import { requireVerifiedUser, workspaceAccess, workspaceNotFound } from "@/lib/workspaces";
import { bankTransferDetailsSchema } from "@/validations/bank-transfer";
import { monoConnectSchema } from "@/validations/mono";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ workspaceId: string }> }) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;
  if (!process.env.MONO_SECRET_KEY) return Response.json({ message: "Bank verification is disabled." }, { status: 503 });

  const body = await request.json().catch(() => undefined);
  if (body === undefined) return Response.json({ message: "Send a valid JSON body." }, { status: 400 });
  const result = monoConnectSchema.safeParse(body);
  if (!result.success) return Response.json({ errors: z.flattenError(result.error) }, { status: 422 });

  const { workspaceId } = await params;
  const owner = { id: workspaceId, ...workspaceAccess(actor.userId, "owner") };
  const workspace = await prisma.business.findFirst({
    where: owner,
    select: { bankTransferDetails: true, monoPendingAccountId: true, monoAccountId: true },
  });
  if (!workspace) return workspaceNotFound();

  const existingBank = bankTransferDetailsSchema.safeParse(workspace.bankTransferDetails);
  const sameDestination = { bankTransferDetails: { equals: workspace.bankTransferDetails ?? Prisma.DbNull } };
  let accountId = workspace.monoPendingAccountId;

  try {
    if (result.data.code) {
      // A Connect code is single-use. Save its account ID before waiting for bank data.
      accountId = await linkMonoAccount(result.data.code);
      const saved = await prisma.business.updateMany({
        where: { ...owner, ...sameDestination, monoPendingAccountId: workspace.monoPendingAccountId },
        data: { monoPendingAccountId: accountId },
      });
      if (!saved.count) return Response.json({ message: "Bank settings changed. Start the link again." }, { status: 409 });
    }

    if (!accountId) {
      return workspace.monoAccountId
        ? Response.json({ connected: true, bankTransferDetails: workspace.bankTransferDetails })
        : Response.json({ message: "Open Mono Connect to authorize a bank account." }, { status: 409 });
    }

    const account = await readMonoAccount(accountId).catch(() => null);
    if (!account) {
      return Response.json({ connected: false, pending: true, message: "Bank details aren’t ready. Check the connection again shortly." }, { status: 202 });
    }
    if (existingBank.success && (
      account.account_number !== existingBank.data.accountNumber || !sameBank(account.institution.bank_code, existingBank.data.bankCode)
    )) {
      return Response.json({ message: "The linked bank must match the workspace receiving account. Review your bank details." }, { status: 409 });
    }

    const destination = existingBank.success ? existingBank.data : bankTransferDetailsSchema.safeParse({
      bankCode: account.institution.bank_code,
      bankName: account.institution.name,
      accountNumber: account.account_number,
      accountName: account.name,
    }).data;
    if (!destination) return Response.json({ message: "Mono couldn’t provide complete bank details. Enter them manually and check the connection again." }, { status: 422 });

    const updated = await prisma.business.updateMany({
      where: { ...owner, ...sameDestination, monoPendingAccountId: accountId },
      data: { monoAccountId: accountId, monoPendingAccountId: null, bankTransferDetails: destination },
    });
    return updated.count ? Response.json({ connected: true, bankTransferDetails: destination }) :
      Response.json({ message: "Bank settings changed. Start the link again." }, { status: 409 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return Response.json({ message: "That bank connection is already linked to another workspace." }, { status: 409 });
    }
    return Response.json({ message: "The bank connection could not be verified." }, { status: 503 });
  }
}
