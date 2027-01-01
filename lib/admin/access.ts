import "server-only";

/**
 * Whether this person runs Majemu itself. It has nothing to do with the ADMIN role inside one business's team.
 * ADMIN_EMAILS holds the addresses, with commas between them. When it's empty, nobody gets in.
 */
export function runsMajemu(user: { email: string | null; emailVerified: Date | null } | null | undefined) {
  // Anyone can type an address when they sign up, so it only counts once it's confirmed.
  if (!user?.email || !user.emailVerified) return false;
  const allowed = (process.env.ADMIN_EMAILS ?? "").split(",").map((email) => email.trim().toLowerCase());
  return allowed.includes(user.email.toLowerCase());
}
