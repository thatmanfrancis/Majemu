"use server";

import { signIn } from "@/auth";
import type { Provider } from "@/lib/auth/providers";

/** Gets the address of Google's or Apple's sign-in page, or nothing when they can't be reached. */
export async function startSignIn(provider: Provider): Promise<string | undefined> {
  if (provider !== "google" && provider !== "apple") return;
  try {
    // Auth.js gives back one of our own addresses, with an error in it, when something went wrong.
    const address = new URL(await signIn(provider, { redirect: false, redirectTo: "/desk" }), "http://localhost");
    if (/^(accounts\.google|appleid\.apple)\.com$/.test(address.hostname)) return address.href;
  } catch (error) {
    console.error(`Could not start the ${provider} sign-in`, error);
  }
}
