import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site-url";
export default function robots(): MetadataRoute.Robots {
  const site = siteUrl();
  return { rules: [{ userAgent: "*", allow: "/", disallow: ["/print/", "/thank-you", "/itinerary/"] }], sitemap: `${site}/sitemap.xml` };
}
