"use client";

import "@/app/(public)/public.css";
import "@/app/(public)/pages.css";
import "@/lib/fonts";

/**
 * Loads the public site's styles for the page-not-found page. They must come from a client component: on Windows,
 * `next dev --webpack` treats styles imported by app/not-found.tsx itself as already loaded, and leaves the page unstyled.
 */
export function NotFoundStyles() {
  return null;
}
