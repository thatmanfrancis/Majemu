import { NextResponse } from "next/server";
import { z } from "zod";
import { signInWithPassword } from "@/lib/auth/credentials";
import { accountClosed } from "@/lib/close-account";
import { sessionCookie } from "@/lib/auth/session";
import { loginSchema } from "@/validations/auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const { AUTH_URL, AUTH_SECRET } = process.env;
  if (!AUTH_URL || !AUTH_SECRET) {
    return NextResponse.json({ message: "Sign-in is unavailable." }, { status: 503 });
  }

  const appUrl = new URL(AUTH_URL);
  const origin = request.headers.get("origin");
  if (origin && origin !== appUrl.origin) {
    return NextResponse.json({ message: "Sign in from the Majemu site." }, { status: 403 });
  }
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return NextResponse.json({ message: "Send an application/json request." }, { status: 415 });
  }

  const body = await request.json().catch(() => undefined);
  if (body === undefined) return NextResponse.json({ message: "Send a valid JSON body." }, { status: 400 });
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ errors: z.flattenError(parsed.error) }, { status: 422 });

  try {
    const result = await signInWithPassword(parsed.data.email, parsed.data.password, AUTH_SECRET);
    if (result.state === "rateLimited") {
      return NextResponse.json({ message: "Too many sign-in attempts. Try again later." }, {
        status: 429, headers: { "Retry-After": String(result.retryAfter) },
      });
    }
    if (result.state === "invalid") {
      return NextResponse.json({ message: "That email and password don’t match. Check both and try again.", state: "invalid" }, { status: 401 });
    }
    if (result.state === "closed") {
      return NextResponse.json({ message: await accountClosed(), state: "closed" }, { status: 403 });
    }
    if (result.state === "unverified") {
      return NextResponse.json({ message: "Confirm your email before you sign in.", state: "unverified" }, { status: 403 });
    }

    const response = NextResponse.json({ message: "Signed in." }, { headers: { "Cache-Control": "no-store" } });
    const cookie = sessionCookie(appUrl.protocol === "https:");
    response.cookies.set(cookie.name, result.session.sessionToken, {
      ...cookie.options, expires: result.session.expires,
    });
    return response;
  } catch {
    return NextResponse.json({ message: "Sign-in is unavailable. Try again later." }, { status: 503 });
  }
}
