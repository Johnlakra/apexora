import type { MetadataRoute } from "next";
import { getDestinations, getPackages } from "@/lib/api";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const [d, p] = await Promise.all([getDestinations(), getPackages()]);
  return [
    { url: site, priority: 1 }, { url: `${site}/destinations` }, { url: `${site}/char-dham-2027`, priority: 0.9 },
    ...(d ?? []).map((x) => ({ url: `${site}/destinations/${x.slug}`, priority: 0.8 })),
    ...(p ?? []).map((x) => ({ url: `${site}/packages/${x.slug}`, priority: 0.9 })),
  ];
}
