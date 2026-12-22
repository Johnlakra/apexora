import type { Metadata } from "next";
import Image from "@/components/CmsImage";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatINR } from "@apexora/shared";
import { getPackage, getPackages, prerenderSlugs } from "@/lib/api";
import PackageExperience from "@/components/package/PackageExperience";
import PolicyBlock from "@/components/package/PolicyBlock";
import { Faq } from "@/components/sections";
import ReviewCard from "@/components/reviews/ReviewCard";

export const revalidate = 300;
export const dynamicParams = true; // slugs not prerendered (new, or API down at build) render on demand
export async function generateStaticParams() {
  return prerenderSlugs(await getPackages(), getPackage);
}
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = await getPackage((await params).slug);
  if (!p) return {};
  return { title: p.seo_title ?? `${p.title} — ${p.nights}N/${p.days}D`, description: p.seo_description ?? p.subtitle,
    openGraph: { images: p.hero_url ? [p.hero_url] : [] } };
}

export default async function PackagePage({ params }: { params: Promise<{ slug: string }> }) {
  const p = await getPackage((await params).slug);
  if (!p) notFound();
  const low = [...p.prices].sort((a, b) => a.selling_price_paise - b.selling_price_paise)[0];
  const facts = [
    ["Duration", `${p.nights} Nights / ${p.days} Days`], ["Group size", p.max_group_size ? `Max ${p.max_group_size} travellers` : null],
    ["Hotels", p.prices.map((x) => `${x.hotel_class}★`).join(" / ")], ["Meals", p.meals_summary],
    ["Food", p.diet_options.length ? p.diet_options.map((d) => ({ veg: "Veg", nonveg: "Non-veg", jain: "Jain" } as Record<string, string>)[d] ?? d).join(" · ") : null],
    ["Vehicle", p.vehicle], ["Tour manager", p.tour_manager], ["Flights", p.flights_included ? `Included${p.flights_note ? ` (${p.flights_note})` : ""}` : "Not included"],
    ["Visa", p.visa_note], ["Tips", p.tips_note],
  ].filter(([, v]) => v) as [string, string][];
  const byStop = (o: number | null | undefined) => p.inclusions.filter((i) => (i.stop_order ?? null) === (o ?? null));

  return (
    <>
      <section className="relative flex min-h-[86svh] items-end overflow-hidden bg-night pb-16 pt-40 text-ivory">
        {p.hero_url && <Image src={p.hero_url} alt="" fill priority sizes="100vw" className="object-cover opacity-55" data-parallax />}
        <div className="absolute inset-0 bg-gradient-to-t from-night via-night/40 to-night/20" />
        <div className="wrap relative">
          <Link href={`/destinations/${p.destination_slug}`} className="text-[13px] font-bold uppercase tracking-[0.24em] text-gold2">← {p.destination_name}</Link>
          {p.offer_active && p.offer_label && (
            <p className="mt-6 block w-fit rounded-full bg-gold px-4 py-1.5 text-[12px] font-bold uppercase tracking-[0.18em] text-night">{p.offer_label}</p>
          )}
          <h1 className="mt-5 max-w-4xl text-[clamp(48px,8vw,108px)] leading-[.95]">{p.title}</h1>
          {p.subtitle && <p className="mt-5 max-w-2xl text-[19px] text-ivory/80">{p.subtitle}</p>}
          <p className="mt-6 text-[15px] tracking-wide text-gold2">{p.route}</p>
          <div className="mt-8 flex flex-wrap items-end gap-6">
            <div><p className="text-[13px] text-soft">From</p><p className="price text-[44px] leading-none">{formatINR(low?.selling_price_paise)}<span className="ml-2 text-[14px] font-normal text-soft">per person</span></p></div>
            <a href="#customise" className="btn">Customise & get PDF</a>
          </div>
        </div>
      </section>

      <section className="wrap grid gap-12 py-20 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <p className="eyebrow">The journey</p>
          <p className="mt-5 font-serif text-[clamp(26px,3vw,36px)] leading-snug" data-reveal>{p.journey_intro}</p>
        </div>
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[22px] bg-line" data-reveal>
          {facts.map(([k, v]) => (
            <div key={k} className="bg-ivory p-5"><dt className="text-[11px] font-bold uppercase tracking-[0.22em] text-gold">{k}</dt><dd className="mt-1.5 text-[15px]">{v}</dd></div>
          ))}
        </dl>
      </section>

      {p.highlights.length > 0 && (
        <section className="bg-navy py-20 text-ivory">
          <div className="wrap">
            <p className="eyebrow">Highlights</p>
            <ul className="mt-8 grid gap-x-10 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
              {[...p.highlights, ...p.food_highlights].map((h, i) => <li key={i} className="flex gap-3 border-b border-gold2/10 pb-4 text-[17px]"><span className="text-gold2">✦</span>{h}</li>)}
            </ul>
          </div>
        </section>
      )}

      <PackageExperience pkg={p} />

      <section className="wrap grid gap-12 pb-20 lg:grid-cols-2">
        <div>
          <h2 className="text-[44px]">What&apos;s included</h2>
          <ul className="mt-6 space-y-3">{byStop(null).map((i, k) => <li key={k} className="flex gap-3"><span className="text-gold">✓</span>{i.text}</li>)}</ul>
          {p.stops.map((s) => byStop(s.order).length ? (
            <div key={s.order} className="mt-6"><p className="text-[12px] font-bold uppercase tracking-[0.22em] text-gold">{s.city} · {s.nights}N</p>
              <ul className="mt-2 space-y-2">{byStop(s.order).map((i, k) => <li key={k} className="flex gap-3"><span className="text-gold">✓</span>{i.text}</li>)}</ul></div>
          ) : null)}
        </div>
        <div>
          <h2 className="text-[44px]">Not included</h2>
          <ul className="mt-6 space-y-3 text-muted">{p.exclusions.map((e, k) => <li key={k} className="flex gap-3"><span>–</span>{e.text}</li>)}</ul>
          {p.what_to_expect.length > 0 && <><h3 className="mt-12 text-[32px]">Good to know</h3>
            <ul className="mt-4 space-y-2 text-muted">{p.what_to_expect.map((w, k) => <li key={k}>· {w}</li>)}</ul></>}
        </div>
      </section>

      {(p.testimonials?.length ?? 0) > 0 && (
        <section className="bg-sand py-20" aria-labelledby="reviews-h">
          <div className="wrap">
            <p className="eyebrow">Travellers on this trip</p>
            <h2 id="reviews-h" className="mt-3 text-[clamp(36px,5vw,56px)]">What they said</h2>
            <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {p.testimonials!.map((t) => <ReviewCard key={t.id} t={t} showTripLink={false} />)}
            </div>
          </div>
        </section>
      )}

      <PolicyBlock policies={p.policies} />
      <Faq items={p.faqs} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
        "@context": "https://schema.org", "@type": "TouristTrip", name: p.title, description: p.subtitle,
        itinerary: { "@type": "ItemList", itemListElement: p.stops.map((s, i) => ({ "@type": "ListItem", position: i + 1, item: { "@type": "Place", name: s.city } })) },
        offers: low ? { "@type": "Offer", price: Math.round(low.selling_price_paise / 100), priceCurrency: "INR", availability: "https://schema.org/InStock" } : undefined,
      }) }} />
    </>
  );
}
