import Link from "next/link";
import { auth } from "@/auth";
import { PilotWorkspace } from "@/components/pilot-workspace";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default async function PilotPage() {
  const session = await auth();
  if (!session?.user) return <main><h1>Majemu pilot</h1><p><Link href="/login">Sign in</Link> to open your workspace.</p></main>;

  return <main>
    <h1>Pilot workspace</h1>
    <p>Signed in as {session.user.email ?? session.user.name}</p>
    <p><a href="/api/auth/signout">Sign out</a></p>
    <PilotWorkspace customer={{ name: session.user.name ?? "", email: session.user.email ?? "" }} />
  </main>;
}
