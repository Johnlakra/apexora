import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site-url";
import { getDestinations, getPackages } from "@/lib/api";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const site = siteUrl();
  const [d, p] = await Promise.all([getDestinations(), getPackages()]);
  return [
    { url: site, priority: 1 }, { url: `${site}/destinations` }, { url: `${site}/char-dham-2027`, priority: 0.9 },
    { url: `${site}/fixed-departures`, priority: 0.8 }, { url: `${site}/offers`, priority: 0.8 }, { url: `${site}/reviews`, priority: 0.6 },
    ...(d ?? []).map((x) => ({ url: `${site}/destinations/${x.slug}`, priority: 0.8 })),
    ...(p ?? []).map((x) => ({ url: `${site}/packages/${x.slug}`, priority: 0.9 })),
  ];
}
