"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { signOut } from "@/auth";
import { businessCookie } from "@/lib/dash/session";

/** Opens another business. The pages check that the person belongs to it. */
export async function chooseBusiness(id: string) {
  (await cookies()).set(businessCookie, String(id).slice(0, 128), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.AUTH_URL?.startsWith("https:") ?? false,
    path: "/desk",
    maxAge: 365 * 24 * 60 * 60,
  });
  redirect("/desk");
}

export async function leave() {
  await signOut({ redirectTo: "/desk/enter" });
}
