"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { startSiteMotion } from "@/lib/site-motion";

export function SiteMotion() {
  const pathname = usePathname();
  useEffect(() => startSiteMotion(), [pathname]);
  return null;
}
