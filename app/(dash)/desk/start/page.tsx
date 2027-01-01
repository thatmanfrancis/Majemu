import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { BusinessForm } from "@/components/dash/business-form";
import { Picture } from "@/components/dash/kit";
import { leave } from "@/lib/dash/actions";
import { getSession } from "@/lib/dash/session";

export const metadata: Metadata = { title: "Name your business" };

export default async function StartPage() {
  const { user, businesses } = await getSession();
  if (!user.verified) {
    return (
      <main className="alone">
        <h1>Confirm your email first.</h1>
        <p>We couldn’t confirm {user.email || "your email"}. Sign out, then create an account with that email to get a code.</p>
        <form action={leave}>
          <button>Sign out</button>
        </form>
      </main>
    );
  }
  return (
    <main className="welcome">
      <section className="black">
        <Link className="logo" href={businesses.length ? "/desk" : "/"}>
          <Image src="/majemu_white.png" alt="Majemu" width={124} height={40} priority />
        </Link>
        <Picture name="paper" priority />
        <h1>{businesses.length ? "Add another business." : "Name your business."}</h1>
        {user.runsMajemu && !businesses.length && (
          <Link className="light" style={{ position: "relative", zIndex: 1 }} href="/admin">
            Open Majemu admin
          </Link>
        )}
      </section>
      <BusinessForm />
    </main>
  );
}
