import "server-only";
import { prisma } from "@/lib/prisma";
import { sender } from "@/lib/settings";

/** The timer should run every few minutes. After an hour of nothing, something is wrong with it. */
export async function readTimer(now = new Date()) {
  const ranAt = (await prisma.jobRun.findUnique({ where: { id: 1 } }))?.ranAt ?? null;
  return { ranAt, working: ranAt !== null && now.getTime() - ranAt.getTime() < 60 * 60_000 };
}

/** What the server is set up with. It says whether each key is there, and never what it is. */
export function readConnections() {
  const { RESEND_API_KEY, AUTH_EMAIL_FROM, MONO_SECRET_KEY, AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET, AUTH_APPLE_ID, AUTH_APPLE_SECRET, APP_OPEN, NODE_ENV, ADMIN_EMAILS } = process.env;
  return {
    email: RESEND_API_KEY && AUTH_EMAIL_FROM ? sender().address : null,
    bank: Boolean(MONO_SECRET_KEY),
    google: Boolean(AUTH_GOOGLE_ID && AUTH_GOOGLE_SECRET),
    apple: Boolean(AUTH_APPLE_ID && AUTH_APPLE_SECRET),
    open: NODE_ENV !== "production" || APP_OPEN === "true",
    admins: (ADMIN_EMAILS ?? "").split(",").map((email) => email.trim().toLowerCase()).filter(Boolean),
  };
}
