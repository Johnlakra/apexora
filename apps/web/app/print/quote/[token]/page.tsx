import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { getQuote } from "@/lib/api";
import ItineraryDocument from "@/components/itinerary/ItineraryDocument";
import PrintToolbar from "@/components/itinerary/PrintToolbar";

export const dynamic = "force-dynamic";

const fileName = (q: any) => `Apexora-${q.snapshot?.package?.slug ?? "itinerary"}-${q.number}-v${q.version}`;

// The tab title becomes the default file name in the browser's "Save as PDF".
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const q = await getQuote(token, false);
  return { title: { absolute: q ? fileName(q) : "Itinerary" }, robots: { index: false, follow: false } };
}

export default async function PrintQuote({ params, searchParams }: {
  params: Promise<{ token: string }>; searchParams: Promise<{ print?: string; render?: string }>;
}) {
  const { token } = await params;
  const { print, render } = await searchParams;
  const q = await getQuote(token, false);
  if (!q) notFound();
  const h = await headers();
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const filename = fileName(q);
  return (
    <>
      {render !== "server" && <PrintToolbar filename={filename} auto={print === "1"} backHref={`/itinerary/${token}`} />}
      <ItineraryDocument q={q} origin={origin} />
    </>
  );
}
