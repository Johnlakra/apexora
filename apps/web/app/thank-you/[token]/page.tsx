import Link from "next/link";
import { notFound } from "next/navigation";
import { formatINR } from "@apexora/shared";
import { getQuote } from "@/lib/api";
import { PUBLIC_API } from "@/lib/client-api";

export const dynamic = "force-dynamic";
export const metadata = { title: "Thank you", robots: { index: false } };

export default async function ThankYou({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const q = await getQuote(token, false);
  if (!q) notFound();
  return (
    <section className="min-h-[100svh] bg-night pb-24 pt-40 text-ivory">
      <div className="wrap max-w-3xl text-center">
        <p className="eyebrow justify-center">Reference {q.lead_code}</p>
        <h1 className="mt-5 text-[clamp(48px,7vw,92px)]">Thank you, {q.customer.name.split(" ")[0]}.</h1>
        <p className="mx-auto mt-5 max-w-xl text-[19px] text-ivory/80">Your personalised itinerary for <b className="text-gold2">{q.snapshot.package.title}</b> is ready. A travel advisor will call you shortly.</p>
        <p className="mt-6 font-serif text-[40px] text-gold2">{formatINR(q.price_breakdown.total_paise)}</p>
        <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row">
          <a className="btn" href={`${PUBLIC_API}/public/quotes/${token}/pdf`} target="_blank" rel="noreferrer">Download PDF</a>
          <Link className="btn btn-ghost" href={`/itinerary/${token}`}>View online</Link>
          <a className="btn btn-ghost" href={q.whatsapp_url} target="_blank" rel="noreferrer">WhatsApp us</a>
        </div>
        <p className="mt-6 text-[13px] text-soft">The PDF takes a few seconds to prepare the first time.</p>
      </div>
    </section>
  );
}
