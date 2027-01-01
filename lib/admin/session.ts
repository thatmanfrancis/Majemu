import "server-only";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/auth";
import { runsMajemu } from "@/lib/admin/access";
import { prisma } from "@/lib/prisma";

/** The signed-in person, if they run Majemu. Read from the database each time, so taking someone off the list works at once. */
export const currentAdmin = cache(async () => {
  const session = await auth();
  if (!session?.user?.id) return { signedIn: false, admin: null };
  const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { id: true, name: true, email: true, emailVerified: true } });
  return { signedIn: true, admin: user && runsMajemu(user) ? { id: user.id, name: user.name || user.email!.split("@")[0], email: user.email! } : null };
});

/** Every admin page calls this before it reads anything. A layout alone isn't enough, because a page can load without running it again. */
export async function requireAdmin() {
  const { signedIn, admin } = await currentAdmin();
  if (!signedIn) redirect("/desk/enter");
  if (!admin) notFound();
  return admin;
}

/** Every admin route calls this first. Everyone else gets the answer for an address that doesn't exist. */
export async function adminOnly() {
  const { admin } = await currentAdmin();
  return admin ? null : Response.json({ message: "Not found." }, { status: 404 });
}
