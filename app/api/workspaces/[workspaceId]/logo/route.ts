import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { requireVerifiedUser, workspaceAccess, workspaceNotFound } from "@/lib/workspaces";
import { logoPath, readLogo } from "@/validations/logo";

export const runtime = "nodejs";

const day = 24 * 60 * 60_000;
const logosADay = 20;

/** Keeps a logo and answers with its address. The business uses it once that address is saved in its details. */
export async function POST(request: Request, { params }: { params: Promise<{ workspaceId: string }> }) {
  const actor = await requireVerifiedUser();
  if (!actor.ok) return actor.response;

  const { workspaceId } = await params;
  const mine = { id: workspaceId, ...workspaceAccess(actor.userId, "manage") };
  if (!(await prisma.business.findFirst({ where: mine, select: { id: true } }))) return workspaceNotFound();
  const uploaded = await readLogo(request);
  if (!uploaded.ok) return uploaded.response;

  const { bytes, contentType } = uploaded.data;
  const digest = createHash("sha256").update(bytes).digest("hex");
  return prisma.$transaction(async (tx) => {
    // One at a time for each business, so that several at once can't pass the limit.
    await tx.$queryRaw`SELECT id FROM "Business" WHERE id = ${workspaceId} FOR UPDATE`;
    if (!(await tx.business.findFirst({ where: mine, select: { id: true } }))) return workspaceNotFound();
    const same = await tx.businessLogo.findUnique({ where: { businessId_digest: { businessId: workspaceId, digest } }, select: { id: true } });
    if (same) return Response.json({ logoUrl: logoPath(same.id) });
    const today = await tx.businessLogo.count({ where: { businessId: workspaceId, createdAt: { gt: new Date(Date.now() - day) } } });
    if (today >= logosADay) return Response.json({ message: "That’s a lot of logos for one day. Try again tomorrow." }, { status: 429 });
    const { id } = await tx.businessLogo.create({ data: { businessId: workspaceId, digest, contentType, bytes }, select: { id: true } });
    return Response.json({ logoUrl: logoPath(id) }, { status: 201 });
  });
}
