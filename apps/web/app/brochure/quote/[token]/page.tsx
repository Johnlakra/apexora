import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getQuote } from "@/lib/api";
import { fromQuote, parseFormat } from "@/lib/brochure";
import BrochureView from "@/components/brochure/BrochureView";
import { siteOrigin, whatsappQr } from "@/lib/brochure-server";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ token: string }>; searchParams: Promise<{ format?: string | string[] }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { token } = await params;
  const q = await getQuote(token, false);
  if (!q?.snapshot?.package) return { title: "Brochure", robots: { index: false, follow: false } };
  const origin = await siteOrigin();
  const data = fromQuote(q, token, origin);
  const title = `${data.headline} — ${data.nights}N/${data.days}D | Apexora Holidays`;
  const abs = data.heroUrl ? new URL(data.heroUrl, origin).href : undefined;
  return {
    title: { absolute: `Apexora-${q.snapshot.package.slug}-${q.number}-brochure` },
    description: data.route,
    robots: { index: false, follow: false },
    openGraph: { type: "website", title, description: data.route, url: data.shareUrl, siteName: "Apexora Holidays", images: abs ? [{ url: abs }] : [] },
  };
}

/** One-page brochure for an issued quote: the frozen snapshot and the customer's own price. */
export default async function QuoteBrochure({ params, searchParams }: Params) {
  const [{ token }, { format }] = await Promise.all([params, searchParams]);
  const [q, origin] = await Promise.all([getQuote(token, false), siteOrigin()]);
  if (!q?.snapshot?.package) notFound();
  const data = fromQuote(q, token, origin);
  const qr = await whatsappQr(data.whatsappUrl);
  return <BrochureView data={data} qrDataUrl={qr} initialFormat={parseFormat(format)} backHref={`/itinerary/${token}`} />;
}
