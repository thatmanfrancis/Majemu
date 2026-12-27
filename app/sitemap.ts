import type { MetadataRoute } from "next";
import { careers, navigation, policies } from "@/components/navigation";
import { siteUrl } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", ...[...navigation, careers, ...policies].map(({ href }) => href)].map((path) => ({ url: `${siteUrl}${path}` }));
}
