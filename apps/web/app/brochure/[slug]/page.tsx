import type { Metadata } from "next";
import { formatINR } from "@apexora/shared";
import { notFound } from "next/navigation";
import { getPackage, getPackagePreview, getSite } from "@/lib/api";
import { fromPackage, parseFormat, uploadedBrochure, type BrochureExtras } from "@/lib/brochure";
import { siteOrigin, whatsappQr } from "@/lib/brochure-server";
import BrochureView from "@/components/brochure/BrochureView";
import BrochureUploaded from "@/components/brochure/BrochureUploaded";
import { PreviewExpired, PreviewRibbon } from "@/components/brochure/PreviewNotice";

type SP = { format?: string | string[]; generated?: string | string[]; preview?: string | string[] };
type Params = { params: Promise<{ slug: string }>; searchParams: Promise<SP> };

/** Staff preview token from the ERP (`?preview=…`), or null for the normal public brochure. */
const previewToken = (sp: SP): string | null => {
  if (sp.preview === undefined) return null;
  const t = Array.isArray(sp.preview) ? sp.preview[0] : sp.preview;
  return t ?? "";
};

/** Preview ignores the slug and looks the package up by token (no cache); an empty token is treated as expired. */
const loadPackage = (slug: string, token: string | null) =>
  token === null ? getPackage(slug) : token ? getPackagePreview(token) : Promise.resolve(null);

const NOINDEX = { index: false, follow: false } as const;

export async function generateMetadata({ params, searchParams }: Params): Promise<Metadata> {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const token = previewToken(sp);
  if (token !== null) {
    // Never advertise the preview URL: no OpenGraph/Twitter overrides, no canonical, not indexable.
    const p = await loadPackage(slug, token);
    return { title: { absolute: p ? `Apexora-${p.slug}-brochure` : "Brochure preview" }, robots: NOINDEX };
  }
  const p = await getPackage(slug);
  if (!p) return { title: "Brochure", robots: NOINDEX };
  const origin = await siteOrigin();
  const data = fromPackage(p as typeof p & BrochureExtras, undefined, origin);
  const title = `${data.headline} — ${p.nights}N/${p.days}D | Apexora Holidays`;
  const price = data.price.amountPaise != null ? ` · from ${formatINR(data.price.amountPaise)} per person` : "";
  const description = `${data.route}${price}`;
  const image = uploadedBrochure(p as BrochureExtras) ?? p.hero_url ?? p.card_url;
  const abs = image ? new URL(image, origin).href : undefined;
  return {
    // The tab title is the default file name for "Save as PDF"; link previews use the OpenGraph title below.
    title: { absolute: `Apexora-${p.slug}-brochure` },
    description,
    robots: NOINDEX,
    openGraph: { type: "website", title, description, url: data.shareUrl, siteName: "Apexora Holidays", images: abs ? [{ url: abs, alt: p.title }] : [] },
    twitter: { card: "summary_large_image", title, description, images: abs ? [abs] : [] },
  };
}

/**
 * One-page package brochure (docs/brochure-spec.md). Serves the uploaded image when the package is set to
 * brochure_mode = "uploaded"; otherwise generates it. Staff can add ?generated=1 to see the generated one (not linked publicly).
 * Staff preview: ?preview=<token> (from the ERP, 30 min) renders drafts/private trips uncached, with a "not published" ribbon.
 * Prices always come from the package payload (never /public/price-quote), so drafts price correctly too.
 */
export default async function PackageBrochure({ params, searchParams }: Params) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const token = previewToken(sp);
  const isPreview = token !== null;
  const [pkg, site, origin] = await Promise.all([loadPackage(slug, token), getSite(), siteOrigin()]);
  if (!pkg) {
    if (isPreview) return <PreviewExpired />;
    notFound();
  }
  const full = pkg as typeof pkg & BrochureExtras;
  const data = fromPackage(full, site?.settings, origin);
  const uploaded = uploadedBrochure(full);
  const ribbon = isPreview ? <PreviewRibbon /> : null;
  if (uploaded && sp.generated !== "1") {
    return <>{ribbon}<BrochureUploaded src={uploaded} title={data.title} fileBase={data.fileBase} shareUrl={data.shareUrl}
      backHref={`/packages/${pkg.slug}`} isPreview={isPreview} /></>;
  }
  const qr = await whatsappQr(data.whatsappUrl);
  return <>{ribbon}<BrochureView data={data} qrDataUrl={qr} initialFormat={parseFormat(sp.format)} backHref={`/packages/${pkg.slug}`} isPreview={isPreview} /></>;
}
