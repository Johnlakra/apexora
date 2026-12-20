import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { getQuote } from "@/lib/api";
import { PUBLIC_API } from "@/lib/client-api";
import ItineraryDocument from "@/components/itinerary/ItineraryDocument";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your itinerary", robots: { index: false } };

export default async function SharedItinerary({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const q = await getQuote(token, true);
  if (!q) notFound();
  const h = await headers();
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? `http://${h.get("host")}`;
  return (
    <div className="bg-sand pb-16 pt-28">
      <div className="wrap mb-6 flex flex-wrap items-center justify-between gap-3">
        <p className="eyebrow">Itinerary {q.number}</p>
        <div className="flex gap-3"><a className="btn" href={`${PUBLIC_API}/public/quotes/${token}/pdf`} target="_blank" rel="noreferrer">Download PDF</a>
          <a className="btn btn-dark" href={q.whatsapp_url} target="_blank" rel="noreferrer">WhatsApp advisor</a></div>
      </div>
      <div className="mx-auto w-fit max-w-full overflow-x-auto shadow-2xl [&_.print-page]:mb-6"><ItineraryDocument q={q} origin={origin} /></div>
    </div>
  );
}
