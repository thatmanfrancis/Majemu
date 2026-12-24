import type { MetadataRoute } from "next";
import { navigation, policies } from "@/components/navigation";
import { siteUrl } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", ...[...navigation, ...policies].map(({ href }) => href)].map((path) => ({ url: `${siteUrl}${path}` }));
}
