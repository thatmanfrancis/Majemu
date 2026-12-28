import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

/** Clients see the logo on their invoice without an account, so anyone with its address can open it. */
export async function GET(_request: Request, { params }: { params: Promise<{ logoId: string }> }) {
  const { logoId } = await params;
  const logo = await prisma.businessLogo.findUnique({ where: { id: logoId }, select: { bytes: true, contentType: true } });
  if (!logo) return new Response(null, { status: 404 });
  return new Response(logo.bytes, {
    headers: {
      "Content-Type": logo.contentType,
      "X-Content-Type-Options": "nosniff",
      // A new logo gets a new address, so this one never changes.
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
