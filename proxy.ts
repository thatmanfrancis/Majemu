import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

const hidden = /^\/(desk|admin|api\/auth|api\/workspaces|api\/admin)([/.]|$)/;
const cookieName = "majemu_desk";
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const same = (one: string, other: string) => timingSafeEqual(Buffer.from(digest(one)), Buffer.from(digest(other)));

/**
 * Keeps the app hidden until it opens. In production these addresses show the page for addresses that don't exist,
 * unless APP_OPEN is "true" or the browser has been let in once with /desk?key=<DESK_KEY>.
 * A close look at the response headers still shows a rewrite, so have the web server drop x-middleware-rewrite.
 * This only hides the app. Every page and route still checks who is signed in.
 */
export function proxy(request: NextRequest) {
  const { APP_OPEN, DESK_KEY, NODE_ENV } = process.env;
  const { pathname, searchParams } = request.nextUrl;
  const open = NODE_ENV !== "production" || APP_OPEN === "true";
  const knowsKey = () => {
    const cookie = request.cookies.get(cookieName)?.value;
    return !!DESK_KEY && DESK_KEY.length >= 32 && !!cookie && same(cookie, digest(DESK_KEY));
  };

  // The installed app starts at "/". People who are signed in go straight to their business.
  if (pathname === "/" && searchParams.get("from") === "app") {
    const signedIn = request.cookies.getAll().some(({ name }) => name.endsWith("authjs.session-token"));
    if (signedIn && (open || knowsKey()))
      return NextResponse.redirect(new URL("/desk", process.env.AUTH_URL ?? request.url), { status: 303, headers: { "Cache-Control": "no-store" } });
  }
  if (open || !hidden.test(pathname) || knowsKey()) return NextResponse.next();

  if (DESK_KEY && DESK_KEY.length >= 32) {
    const key = searchParams.get("key");
    if (pathname === "/desk" && key && same(key, DESK_KEY)) {
      // Drop the key from the address so that it doesn't stay in the browser's history.
      const response = NextResponse.redirect(new URL("/desk", process.env.AUTH_URL ?? request.url), { status: 303, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
      response.cookies.set(cookieName, digest(DESK_KEY), {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.AUTH_URL?.startsWith("https:") ?? false,
        path: "/",
        maxAge: 90 * 24 * 60 * 60,
      });
      return response;
    }
  }
  return NextResponse.rewrite(new URL("/page-not-found", request.url));
}

// The matcher is sent to browsers in a script, so it must not name the hidden addresses.
export const config = { matcher: ["/((?!_next/static|_next/image).*)"] };
