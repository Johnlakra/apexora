import Link from "next/link";
import { notFound } from "next/navigation";
import { formatINR } from "@apexora/shared";
import { getQuote } from "@/lib/api";
import PageBackdrop from "@/components/PageBackdrop";

export const dynamic = "force-dynamic";
export const metadata = { title: "Thank you", robots: { index: false } };

export default async function ThankYou({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const q = await getQuote(token, false);
  if (!q) notFound();
  // Server-rendered PDF when the API provides one; otherwise the browser print page.
  const serverPdf = typeof q.pdf_url === "string" && /^https?:\/\//.test(q.pdf_url) ? q.pdf_url : null;
  const pdfHref = serverPdf ?? `/print/quote/${token}?print=1`;
  return (
    <section className="relative min-h-[100svh] overflow-hidden bg-night pb-24 pt-40 text-ivory">
      <PageBackdrop src="/img/cta-night-1193.webp" />
      <div className="wrap relative max-w-3xl text-center">
        <p className="eyebrow justify-center">Reference {q.lead_code}</p>
        <h1 className="mt-5 text-[clamp(48px,7vw,92px)]">Thank you, {q.customer.name.split(" ")[0]}.</h1>
        <p className="mx-auto mt-5 max-w-xl text-[19px] text-ivory/80">Your personalised itinerary for <b className="text-gold2">{q.snapshot.package.title}</b> is ready. A travel advisor will call you shortly.</p>
        <p className="price mt-6 text-[40px] text-gold2">{formatINR(q.price_breakdown.total_paise)}</p>
        <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row">
          <a className="btn" href={pdfHref} target="_blank" rel="noreferrer">Download PDF</a>
          <Link className="btn btn-ghost" href={`/itinerary/${token}`}>View online</Link>
          <a className="btn btn-ghost" href={q.whatsapp_url} target="_blank" rel="noreferrer">WhatsApp us</a>
        </div>
        {!serverPdf && <p className="mt-6 text-[13px] text-soft">Download PDF opens a print window — choose “Save as PDF”.</p>}
        <p className="mt-2 text-[14px]"><a className="font-bold text-gold2 underline-offset-4 hover:underline" href={`/brochure/quote/${token}`} target="_blank" rel="noopener">
          One-page brochure of your trip — to share on WhatsApp</a></p>
      </div>
    </section>
  );
}
