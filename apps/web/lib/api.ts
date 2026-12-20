import "server-only";
import type { Destination, PackageCard, PackageDetail, PageData, SiteData } from "./types";

const API = process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

async function get<T>(path: string, tags: string[], revalidate = 300): Promise<T | null> {
  try {
    const res = await fetch(`${API}${path}`, { next: { tags, revalidate } });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`${res.status} ${path}`);
    return (await res.json()) as T;
  } catch (e) {
    console.error("[api]", path, e);
    return null;
  }
}

export const getSite = () => get<SiteData>("/public/site", ["site"]);
export const getPage = (slug: string) => get<PageData>(`/public/pages/${slug}`, ["pages", `page:${slug}`, slug === "home" ? "home" : "pages"]);
export const getDestinations = (region?: string) =>
  get<Destination[]>(`/public/destinations${region ? `?region=${region}` : ""}`, ["destinations"]);
export const getDestination = (slug: string) =>
  get<Destination & { packages: PackageCard[]; faqs: { question: string; answer: string }[] }>(`/public/destinations/${slug}`, ["destinations", "packages"]);
export const getPackages = (qs = "") => get<PackageCard[]>(`/public/packages${qs}`, ["packages"]);
export const getPackage = (slug: string) => get<PackageDetail>(`/public/packages/${slug}`, ["packages", `package:${slug}`]);
export async function getQuote(token: string, track = true) {
  try {
    const res = await fetch(`${API}/public/quotes/${token}?track=${track}`, { cache: "no-store" });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}
