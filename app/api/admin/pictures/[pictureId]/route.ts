import { adminOnly } from "@/lib/admin/session";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ pictureId: string }> }) {
  const refused = await adminOnly();
  if (refused) return refused;
  const picture = await prisma.emailPicture.findUnique({ where: { id: (await params).pictureId }, select: { bytes: true, contentType: true } });
  if (!picture) return new Response(null, { status: 404 });
  return new Response(picture.bytes, { headers: { "Content-Type": picture.contentType, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=86400, immutable" } });
}
