import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { EnterForm } from "@/components/desk/forms";
import { SocialSignIn } from "@/components/desk/social";
import { accountClosed } from "@/lib/close-account";
import { socialProviders } from "@/lib/auth/providers";

export const metadata: Metadata = { title: "Sign in | Majemu" };

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string | string[] }> }) {
  if ((await auth())?.user) redirect("/desk");
  // Auth.js sends people back here with an error when a Google or Apple sign-in fails.
  const { error } = await searchParams;
  const problem = !error
    ? ""
    : error === "AccountClosed"
      ? await accountClosed()
      : error === "OAuthAccountNotLinked"
        ? "That email already has a Majemu account. Sign in with your password."
        : "That sign-in didn’t go through. Try again.";
  return (
    <EnterForm problem={problem}>
      <SocialSignIn providers={socialProviders()} />
    </EnterForm>
  );
}
