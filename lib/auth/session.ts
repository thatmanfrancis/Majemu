import "server-only";

export const sessionMaxAge = 30 * 24 * 60 * 60;

export function sessionCookie(secure: boolean) {
  return {
    name: `${secure ? "__Secure-" : ""}authjs.session-token`,
    options: { httpOnly: true, sameSite: "lax" as const, path: "/", secure },
  };
}
