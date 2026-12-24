import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { BeginForm } from "@/components/desk/forms";
import { SocialSignIn } from "@/components/desk/social";
import { socialProviders } from "@/lib/auth/providers";

export const metadata: Metadata = { title: "Create an account | Majemu" };

export default async function Page() {
  if ((await auth())?.user) redirect("/desk");
  return (
    <BeginForm>
      <SocialSignIn providers={socialProviders()} />
    </BeginForm>
  );
}
