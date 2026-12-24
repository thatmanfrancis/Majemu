import "server-only";

export type Provider = "google" | "apple";

/** The social sign-ins that have their keys set in the environment. */
export function socialProviders(): Provider[] {
  const { AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET, AUTH_APPLE_ID, AUTH_APPLE_SECRET } = process.env;
  return [
    ...(AUTH_GOOGLE_ID && AUTH_GOOGLE_SECRET ? (["google"] as const) : []),
    ...(AUTH_APPLE_ID && AUTH_APPLE_SECRET ? (["apple"] as const) : []),
  ];
}
