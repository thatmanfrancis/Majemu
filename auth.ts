import "server-only";
import { PrismaAdapter } from "@auth/prisma-adapter";
import NextAuth, { type DefaultSession, type NextAuthConfig } from "next-auth";
import Apple from "next-auth/providers/apple";
import Google from "next-auth/providers/google";
import { prisma } from "@/lib/prisma";
import { joinInvitedTeams } from "@/lib/team";
import { sessionCookie, sessionMaxAge } from "@/lib/auth/session";

declare module "next-auth" {
  interface Session {
    user: DefaultSession["user"] & { id: string };
  }
}

export const { auth, handlers, signIn, signOut } = NextAuth(() => {
  const providers: NextAuthConfig["providers"] = [];
  const { AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET, AUTH_APPLE_ID, AUTH_APPLE_SECRET } = process.env;

  if (AUTH_GOOGLE_ID && AUTH_GOOGLE_SECRET) {
    providers.push(Google({ clientId: AUTH_GOOGLE_ID, clientSecret: AUTH_GOOGLE_SECRET }));
  }

  if (AUTH_APPLE_ID && AUTH_APPLE_SECRET) {
    providers.push(Apple({ clientId: AUTH_APPLE_ID, clientSecret: AUTH_APPLE_SECRET }));
  }

  return {
    adapter: PrismaAdapter(prisma),
    providers,
    pages: { signIn: "/desk/enter", error: "/desk/enter" },
    session: { strategy: "database", maxAge: sessionMaxAge },
    ...(process.env.AUTH_URL ? { cookies: { sessionToken: sessionCookie(new URL(process.env.AUTH_URL).protocol === "https:") } } : {}),
    callbacks: {
      async signIn({ user }) {
        // Someone new has no row here yet.
        const known = user.id && await prisma.user.findUnique({ where: { id: user.id }, select: { closedAt: true } });
        return known && known.closedAt ? "/desk/enter?error=AccountClosed" : true;
      },
      session({ session, user }) {
        session.user.id = user.id;
        return session;
      },
    },
    events: {
      async signIn({ user, account, profile }) {
        if (account?.provider !== "google" && account?.provider !== "apple") return;
        const emailVerifiedClaim: unknown = profile?.email_verified;
        const verified = emailVerifiedClaim === true ||
          (account.provider === "apple" && emailVerifiedClaim === "true");
        if (!verified || !user.email || typeof profile?.email !== "string" ||
          profile.email.toLowerCase() !== user.email.toLowerCase()) return;

        // Only mark the address Auth.js actually attached to the signed-in account.
        const confirmed = await prisma.user.updateMany({
          where: { id: user.id, email: user.email, emailVerified: null },
          data: { emailVerified: new Date() },
        });
        if (confirmed.count && user.id) await joinInvitedTeams(prisma, user.id, user.email);
      },
    },
  };
});
