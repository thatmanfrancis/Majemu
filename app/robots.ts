import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

// Search engines and AI assistants are all welcome on the public pages. Don't list hidden addresses here, because anyone can read this file.
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: "/api/" }, sitemap: `${siteUrl}/sitemap.xml` };
}
