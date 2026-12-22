import "server-only";
import type { Destination, PackageCard, PackageDetail, PageData, PublicDeparture, SiteData, TestimonialPage } from "./types";

const API = process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

/** True while `next build` prerenders pages — the API may legitimately be offline then. */
const isBuild = () => process.env.NEXT_PHASE === "phase-production-build";

/**
 * GET from the public API.
 * - 404 → null (callers turn that into notFound()).
 * - 5xx / network error / timeout → throws at runtime, so Next keeps serving the last good (ISR) page
 *   instead of caching an empty page or a 404 while the API is cold-starting.
 * - During `next build` an error returns null instead, so a build with the API offline still succeeds
 *   (pages then revalidate later) — except for `strict` (detail) fetches, see below.
 * - `strict` (detail pages that call notFound()) → throws even during the build: null must only ever mean
 *   "the API said 404", or a real slug gets prerendered as a cached 404. Detail routes only prerender slugs
 *   that `prerenderSlugs()` has already fetched successfully, so this cannot fail an offline build.
 * - `tolerant` (site chrome only) → null on any error, so the header/footer never take a page down.
 */
type GetOpts = { revalidate?: number; tolerant?: boolean; strict?: boolean };
async function get<T>(path: string, tags: string[], { revalidate = 300, tolerant = false, strict = false }: GetOpts = {}): Promise<T | null> {
  try {
    const res = await fetch(`${API}${path}`, { next: { tags, revalidate } });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`API ${res.status} for ${path}`);
    return (await res.json()) as T;
  } catch (e) {
    console.error("[api]", path, e);
    if (tolerant || (isBuild() && !strict)) return null;
    throw e;
  }
}

/**
 * Slugs to prerender for a detail route: only those whose detail fetch succeeds right now (it lands in the
 * fetch cache, so the page render reuses it). Anything that fails or 404s is left out and rendered on demand
 * at runtime (dynamicParams), where an API error throws instead of caching a 404. API offline → [].
 */
export async function prerenderSlugs(items: { slug: string }[] | null, detail: (slug: string) => Promise<unknown>) {
  const slugs = (items ?? []).map((i) => i.slug);
  const results = await Promise.allSettled(slugs.map((slug) => detail(slug)));
  const ok = slugs.filter((_, i) => { const r = results[i]; return r.status === "fulfilled" && r.value != null; });
  if (ok.length < slugs.length) console.warn(`[api] prerendering ${ok.length}/${slugs.length}; the rest render on demand`);
  return ok.map((slug) => ({ slug }));
}

export const getSite = () => get<SiteData>("/public/site", ["site"], { tolerant: true });
// Pages carry testimonials, offers and departure-driven sections, so they also listen to those tags.
export const getPage = (slug: string) =>
  get<PageData>(`/public/pages/${slug}`, ["pages", `page:${slug}`, slug === "home" ? "home" : "pages", "testimonials", "offers", "packages"]);
export const getDestinations = (region?: string) =>
  get<Destination[]>(`/public/destinations${region ? `?region=${region}` : ""}`, ["destinations"]);
export const getDestination = (slug: string) =>
  get<Destination & { packages: PackageCard[]; faqs: { question: string; answer: string }[] }>(`/public/destinations/${slug}`, ["destinations", "packages"], { strict: true });
export const getPackages = (qs = "") => get<PackageCard[]>(`/public/packages${qs}`, ["packages", ...(qs.includes("offer=") ? ["offers"] : [])]);
export const getOfferPackages = () => getPackages("?offer=true");
export const getPackage = (slug: string) =>
  get<PackageDetail>(`/public/packages/${slug}`, ["packages", `package:${slug}`, "departures", "offers", "testimonials"], { strict: true });

const qs = (params: Record<string, string | number | boolean | undefined | null>) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") q.set(k, String(v));
  const s = q.toString();
  return s ? `?${s}` : "";
};
export const getDepartures = (p: { destination?: string; month?: string; trip_type?: string; limit?: number } = {}) =>
  get<PublicDeparture[]>(`/public/departures${qs(p)}`, ["departures", "packages"]);
export const getTestimonials = (p: { package?: string; destination?: string; with_photos?: boolean; page?: number; page_size?: number } = {}) =>
  get<TestimonialPage>(`/public/testimonials${qs(p)}`, ["testimonials"]);
export async function getQuote(token: string, track = true) {
  try {
    const res = await fetch(`${API}/public/quotes/${token}?track=${track}`, { cache: "no-store" });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`API ${res.status} for quote`);
    return await res.json();
  } catch (e) {
    console.error("[api] quote", e);
    if (isBuild()) return null;
    throw e;
  }
}

/**
 * Staff preview of a package (drafts and private custom trips included) via a short-lived token from the ERP.
 * Never cached: no tags, no ISR. 404 (invalid / expired token) → null; other failures throw.
 */
export async function getPackagePreview(token: string): Promise<PackageDetail | null> {
  const path = `/public/packages/preview/${encodeURIComponent(token)}`;
  try {
    const res = await fetch(`${API}${path}`, { cache: "no-store" });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`API ${res.status} for package preview`);
    return (await res.json()) as PackageDetail;
  } catch (e) {
    console.error("[api] package preview", e);
    throw e;
  }
}
