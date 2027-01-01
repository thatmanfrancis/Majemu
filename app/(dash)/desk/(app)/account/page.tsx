import type { Metadata } from "next";
import Link from "next/link";
import { PageHead } from "@/components/dash/kit";
import { ResetPassword } from "@/components/dash/reset-password";
import { YourName } from "@/components/dash/your-name";
import { InstallButton } from "@/components/install";
import { signInNames } from "@/lib/auth/password-reset";
import { leave } from "@/lib/dash/actions";
import { initials } from "@/lib/dash/display";
import { getSession } from "@/lib/dash/session";
import { prisma } from "@/lib/prisma";
import { contactEmail } from "@/lib/settings";

export const metadata: Metadata = { title: "Your account" };

export default async function AccountPage() {
  const { user, businesses } = await getSession();
  const { passwordHash, accounts } = await prisma.user.findUniqueOrThrow({
    where: { id: user.id },
    select: { passwordHash: true, accounts: { select: { provider: true } } },
  });
  const email = await contactEmail();
  const names = new Intl.ListFormat("en", { type: "conjunction" }).format(businesses.map(({ name }) => name));
  return (
    <>
      <PageHead title="Your account" />
      <div className="stack narrow">
        <section className="card">
          <div className="apart fall">
            <div className="row" style={{ flexWrap: "nowrap", gap: 18, minWidth: 0 }}>
              <span className="initials large black">{initials(user.name)}</span>
              <span style={{ minWidth: 0 }}>
                <h2>{user.name}</h2>
                <small style={{ marginTop: 5 }}>{user.email}, confirmed</small>
              </span>
            </div>
            <YourName name={user.name} />
          </div>
        </section>
        <section className="card">
          <ResetPassword email={user.email} signInWith={passwordHash ? undefined : signInNames(accounts) || undefined} />
        </section>
        <section className="card">
          <div className="apart fall">
            <span>
              <b>Your businesses</b>
              <small>{names}</small>
            </span>
            <Link className="light" href="/desk/start">
              Add a business
            </Link>
          </div>
        </section>
        <section className="card install">
          <div className="apart fall">
            <span>
              <b>Majemu on this device</b>
              <small>Open it from your home screen or your apps.</small>
            </span>
            <InstallButton className="light">Install Majemu</InstallButton>
          </div>
        </section>
        {user.runsMajemu && (
          <section className="card">
            <div className="apart fall">
              <span>
                <b>Majemu admin</b>
                <small>The waitlist, ideas, businesses and emails.</small>
              </span>
              <Link className="light" href="/admin">
                Open admin
              </Link>
            </div>
          </section>
        )}
        <section className="card">
          <div className="apart fall">
            <span>
              <b>Need help?</b>
              <small>Questions, or closing your account: {email}</small>
            </span>
            <a className="light" href={`mailto:${email}`}>
              Email us
            </a>
          </div>
        </section>
        <form action={leave}>
          <button>Sign out</button>
        </form>
      </div>
    </>
  );
}
