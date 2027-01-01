import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/auth";
import { runsMajemu } from "@/lib/admin/access";
import { resolveInvoiceStyle } from "@/lib/invoices";
import { prisma } from "@/lib/prisma";
import { joinInvitedTeams } from "@/lib/team";
import { workspaceAccess, workspaceProfile } from "@/lib/workspaces";

export const businessCookie = "majemu_business";
export const sidebarCookie = "majemu_sidebar";

export type Role = "OWNER" | "ADMIN" | "STAFF";

/** Who is signed in and the businesses they can open. Sends everyone else to the sign-in page. */
export const getSession = cache(async () => {
  const session = await auth();
  if (!session?.user?.id) redirect("/desk/enter");
  const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { id: true, name: true, email: true, emailVerified: true, closedAt: true } });
  if (!user) redirect("/desk/enter");
  if (user.closedAt) {
    // Closing already signs everyone out. This catches a sign-in that finished at the same moment.
    await prisma.session.deleteMany({ where: { userId: user.id } });
    redirect("/desk/enter?error=AccountClosed");
  }

  const findRows = () => prisma.business.findMany({
    where: workspaceAccess(user.id, "read"),
    select: {
      ...workspaceProfile,
      invoiceStyle: true,
      ownerId: true,
      members: { where: { userId: user.id }, select: { role: true, canRecordExpenses: true } },
    },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
  let rows = await findRows();
  // Someone invited after they confirmed their email, or whose invite was missed then, joins here.
  if (!rows.length && user.emailVerified && user.email && await joinInvitedTeams(prisma, user.id, user.email)) rows = await findRows();
  return {
    user: { id: user.id, name: user.name || user.email?.split("@")[0] || "You", email: user.email ?? "", verified: Boolean(user.emailVerified), runsMajemu: runsMajemu(user) },
    businesses: rows.map(({ ownerId, members, defaultVatPct, invoiceStyle, ...profile }) => {
      const role: Role = ownerId === user.id ? "OWNER" : (members[0]?.role ?? "STAFF");
      return {
        ...profile,
        look: resolveInvoiceStyle(profile.logoUrl, invoiceStyle),
        defaultVatPct: defaultVatPct.toString(),
        role,
        addsExpenses: role !== "STAFF" || Boolean(members[0]?.canRecordExpenses),
      };
    }),
  };
});

/**
 * The business that is open. Pages that need more than looking say who may see them,
 * and everyone else goes to the invoices. The API checks every change again.
 */
export async function openBusiness(needs: "read" | "manage" | "owner" | "expenses" = "read") {
  const { user, businesses } = await getSession();
  if (!user.verified) redirect("/desk/start");
  const chosen = (await cookies()).get(businessCookie)?.value;
  const business = businesses.find(({ id }) => id === chosen) ?? businesses[0];
  if (!business) redirect("/desk/start");
  const allowed = { read: true, manage: business.role !== "STAFF", owner: business.role === "OWNER", expenses: business.addsExpenses }[needs];
  if (!allowed) redirect("/desk/invoices");
  return { user, business, businesses, canManage: business.role !== "STAFF", base: `/api/workspaces/${business.id}` };
}

export type Business = Awaited<ReturnType<typeof openBusiness>>["business"];
