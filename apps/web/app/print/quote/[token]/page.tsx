import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { getQuote } from "@/lib/api";
import ItineraryDocument from "@/components/itinerary/ItineraryDocument";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default async function PrintQuote({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const q = await getQuote(token, false);
  if (!q) notFound();
  const h = await headers();
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? `http://${h.get("host")}`;
  return <ItineraryDocument q={q} origin={origin} />;
}
