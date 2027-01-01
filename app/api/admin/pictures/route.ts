import { adminOnly } from "@/lib/admin/session";
import { prisma } from "@/lib/prisma";
import { jpeg, png, readUpload } from "@/validations/upload";

export const runtime = "nodejs";

const formats = new Map([
  ["image/jpeg", jpeg],
  ["image/png", png],
]);

/** Keeps a picture for an email and answers with its ID. The browser makes it smaller first, because it travels inside every copy. */
export async function POST(request: Request) {
  const refused = await adminOnly();
  if (refused) return refused;
  const uploaded = await readUpload(request, formats, 1024 * 1024, {
    type: "The picture has to be a PNG or a JPEG.",
    size: "That picture is too big. Try a smaller one.",
    empty: "Choose a picture.",
    broken: "The picture didn’t go through. Try again.",
    wrong: "We couldn’t read that picture. Try another one.",
  });
  if (!uploaded.ok) return uploaded.response;
  const { bytes, contentType } = uploaded.data;
  const { id } = await prisma.emailPicture.create({ data: { bytes, contentType }, select: { id: true } });
  return Response.json({ id }, { status: 201 });
}
