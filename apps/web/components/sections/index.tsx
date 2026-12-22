import Link from "next/link";
import Image from "@/components/CmsImage";
import type { Section } from "@/lib/types";
import PackageCard from "@/components/PackageCard";
import DestinationRail from "./DestinationRail";
import EnquiryForm from "@/components/EnquiryForm";
import HeroSearch from "./HeroSearch";
import { getSite } from "@/lib/api";
import type { MomentPhoto, PackageCard as Card, Testimonial } from "@/lib/types";
import ReviewCard from "@/components/reviews/ReviewCard";
import MomentsGallery from "@/components/reviews/MomentsGallery";
import HeroPhoto from "@/components/HeroPhoto";

type P = Record<string, any>;

function Heading({ p, light = false, center = false }: { p: P; light?: boolean; center?: boolean }) {
  return (
    <div className={center ? "mx-auto max-w-3xl text-center" : "max-w-3xl"} data-reveal>
      {p.eyebrow && <p className={`eyebrow ${center ? "justify-center" : ""}`}>{p.eyebrow}</p>}
      {p.title && <h2 className={`mt-4 text-[clamp(40px,6vw,76px)] ${light ? "text-ivory" : "text-ink"}`}>{p.title}</h2>}
      {p.subtitle && <p className={`mt-5 text-[18px] ${light ? "text-soft" : "text-muted"}`}>{p.subtitle}</p>}
    </div>
  );
}

/** Split a headline into words/characters for the entrance animation (screen readers get the plain text). */
function SplitTitle({ text }: { text: string }) {
  let i = 0;
  return (
    <>
      {text.split(/\s+/).map((w, wi) => (
        <span key={wi}>
          <span className="w" aria-hidden>{[...w].map((c, ci) => <span key={ci} className="c" style={{ ["--i" as any]: i++ }}>{c}</span>)}</span>
          {" "}
        </span>
      ))}
    </>
  );
}

async function Hero({ p }: { p: P }) {
  const site = await getSite();
  const groups = (site?.navigation ?? []).map((r) => ({ name: r.name, destinations: r.destinations.map((d) => ({ slug: d.slug, name: d.name })) }));
  const showGlobe = p.show_globe !== false;
  const search = p.show_search !== false;
  return (
    <>
    <section className="apx-hero apx-screen text-ivory">
      <div className="hbg" aria-hidden>
        {p.video_url
          ? <video className="absolute inset-0 h-full w-full object-cover opacity-55" style={{ objectPosition: p.image_focus || "center 40%" }} src={p.video_url} autoPlay muted loop playsInline poster={p.image_url} />
          : <HeroPhoto src={p.image_url} focus={p.image_focus || "68% 40%"} opacity={0.6} />}
      </div>
      <div className="wrap relative z-[1] flex w-full flex-1 flex-col">
        <div className={`apx-grid grid flex-1 items-center gap-[clamp(16px,calc(3*var(--vh)),40px)] ${showGlobe ? "lg:grid-cols-[1.15fr_.85fr]" : ""}`}>
          <div>
            {p.eyebrow && <p className="apx-kick hx" style={{ ["--d" as any]: 0 }}>{p.eyebrow}</p>}
            <h1 className="apx-h1 font-normal text-ivory" aria-label={p.title}>
              <SplitTitle text={p.title ?? ""} />
            </h1>
            {p.subtitle && <p className="apx-sub apx-short-hide hx max-w-[31em] text-[#D5DBE6]" style={{ ["--d" as any]: 1 }}>{p.subtitle}</p>}
            <div className="apx-ctas hx flex flex-wrap gap-3" style={{ ["--d" as any]: 2 }}>
              {p.primary_cta && <Link href={p.primary_cta.href} className="btn">{p.primary_cta.label} <span aria-hidden>→</span></Link>}
              {p.secondary_cta && <Link href={p.secondary_cta.href} className="btn btn-ghost">{p.secondary_cta.label}</Link>}
            </div>
          </div>
          {showGlobe && (
            <div className="apx-globe max-lg:order-first" aria-hidden>
              <div className="gin"><div className="ring" /><div className="ring r2" /><div className="orb"><i /></div>
              <img src="/brand/globe.png" alt="" width={776} height={397} className="globe-img" /></div>
            </div>
          )}
        </div>
        <div className="apx-hbar">
          <div className="apx-cue hx" style={{ ["--d" as any]: 3 }}><i />Scroll to explore</div>
          {search && <div className="hx flex-[0_1_760px]" style={{ ["--d" as any]: 4 }}><HeroSearch groups={groups} /></div>}
        </div>
      </div>
    </section>
    {/* phones & tablets: the search can't fit inside one screen with the headline, so it opens the page right under the hero */}
    {search && <div className="bg-night pb-10 pt-2 lg:hidden"><div className="wrap"><HeroSearch groups={groups} /></div></div>}
    </>
  );
}

function Signature({ p }: { p: P }) {
  const pk = p.packages ?? [];
  if (!pk.length) return null;
  return (
    <section className="wrap py-28">
      <Heading p={p} />
      <div className="mt-14 grid gap-8 md:grid-cols-2 lg:grid-cols-3">
        {pk.map((x: any, i: number) => <div key={x.slug} data-reveal data-delay={i * 0.08}><PackageCard p={x} /></div>)}
      </div>
    </section>
  );
}

function Assurance({ p }: { p: P }) {
  return (
    <section className="bg-navy py-28 text-ivory">
      <div className="wrap">
        <Heading p={p} light />
        <div className="mt-14 grid gap-px overflow-hidden rounded-[22px] bg-gold2/15 sm:grid-cols-2 lg:grid-cols-5">
          {(p.items ?? []).map((it: any, i: number) => (
            <div key={i} className="bg-navy p-7" data-reveal data-delay={i * 0.06}>
              <p className="font-serif text-[46px] leading-none text-gold2">0{i + 1}</p>
              <h3 className="mt-5 text-[26px] text-ivory">{it.title}</h3>
              <p className="mt-2 text-[15px] text-soft">{it.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Spotlight({ p }: { p: P }) {
  return (
    <section className="relative overflow-hidden bg-night py-32 text-ivory">
      <HeroPhoto src={p.image_url} opacity={0.4} priority={false} focus="center" />
      <div className="absolute inset-0 bg-gradient-to-r from-night via-night/70 to-transparent" />
      <div className="wrap relative max-w-3xl">
        <Heading p={p} light />
        {p.text && <p className="mt-6 max-w-xl text-[18px] text-ivory/80" data-reveal>{p.text}</p>}
        {p.cta && <Link href={p.cta.href} className="btn mt-10" data-reveal>{p.cta.label}</Link>}
      </div>
    </section>
  );
}

function WhyUs({ p }: { p: P }) {
  return (
    <section className="wrap py-28">
      <Heading p={p} />
      <div className="mt-14 grid gap-8 md:grid-cols-3">
        {(p.items ?? []).map((it: any, i: number) => (
          <article key={i} data-reveal data-delay={i * 0.08}>
            {it.image_url && <div className="relative aspect-[4/5] overflow-hidden rounded-[22px]"><Image src={it.image_url} alt="" fill sizes="33vw" className="object-cover" /></div>}
            <h3 className="mt-6 text-[30px]">{it.title}</h3>
            <p className="mt-2 text-muted">{it.text}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

function Testimonials({ p }: { p: P }) {
  const items: Testimonial[] = (p.items ?? []).filter((t: Testimonial) => t && t.quote);
  if (!items.length) return null;
  return (
    <section className="bg-sand py-28">
      <div className="wrap">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <Heading p={p} />
          <Link href="/reviews" className="text-[15px] font-bold text-navy underline-offset-4 hover:underline" data-reveal>All reviews →</Link>
        </div>
        <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {items.map((t, i) => <ReviewCard key={t.id ?? i} t={t} />)}
        </div>
      </div>
    </section>
  );
}

function TravellerMoments({ p }: { p: P }) {
  const photos: MomentPhoto[] = (p.photos ?? []).filter((x: MomentPhoto) => x && x.url);
  if (!photos.length) return null;
  return (
    <section className="wrap py-28">
      <Heading p={{ eyebrow: "Traveller moments", title: "Real trips, real photos", ...p }} />
      <MomentsGallery photos={photos} />
    </section>
  );
}

function Offers({ p }: { p: P }) {
  const cards: Card[] = (p.packages ?? []).filter((c: Card) => c && c.slug);
  const list = typeof p.limit === "number" ? cards.slice(0, p.limit) : cards;
  if (!list.length) return null;
  return (
    <section className="bg-night py-28 text-ivory">
      <div className="wrap">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <Heading p={{ eyebrow: "Special offers", title: "Limited-time journeys", ...p }} light />
          <Link href="/offers" className="text-[15px] font-bold text-gold2 underline-offset-4 hover:underline" data-reveal>See all offers →</Link>
        </div>
        <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {list.map((c) => <PackageCard key={c.slug} p={c} />)}
        </div>
      </div>
    </section>
  );
}

function Cta({ p }: { p: P }) {
  return (
    <section id="enquire" className="relative overflow-hidden bg-night py-28 text-ivory">
      {p.image_url && <Image src={p.image_url} alt="" fill sizes="100vw" className="object-cover opacity-30" />}
      <div className="wrap relative grid gap-12 lg:grid-cols-2 lg:items-center">
        <div>
          <h2 className="text-[clamp(42px,6vw,80px)]" data-reveal>{p.title}</h2>
          {p.text && <p className="mt-6 max-w-md text-[18px] text-ivory/80" data-reveal>{p.text}</p>}
        </div>
        <div className="rounded-[26px] bg-ivory p-6 text-ink md:p-9" data-reveal><EnquiryForm source="website_form" /></div>
      </div>
    </section>
  );
}

function RichText({ p }: { p: P }) {
  return (
    <section className="wrap max-w-3xl py-20">
      {p.title && <h2 className="text-[48px]">{p.title}</h2>}
      <div className="prose mt-6 text-[18px] text-muted [&_a]:text-gold [&_p]:mb-4" dangerouslySetInnerHTML={{ __html: p.html ?? "" }} />
    </section>
  );
}

export function Faq({ items, title = "Questions, answered" }: { items: { question: string; answer: string }[]; title?: string }) {
  if (!items?.length) return null;
  return (
    <section className="wrap max-w-4xl py-24">
      <h2 className="text-[48px]">{title}</h2>
      <div className="mt-10 divide-y divide-line border-y border-line">
        {items.map((f, i) => (
          <details key={i} className="group py-5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-6 font-serif text-[24px]">{f.question}
              <span className="text-gold transition-transform group-open:rotate-45">+</span></summary>
            <p className="mt-3 text-muted">{f.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

const REGISTRY: Record<string, (props: { p: P }) => React.ReactNode | Promise<React.ReactNode>> = {
  hero: Hero, destination_rail: DestinationRail, signature_journeys: Signature, assurance: Assurance, spotlight: Spotlight,
  why_us: WhyUs, testimonials: Testimonials, traveller_moments: TravellerMoments, offers: Offers, cta: Cta, rich_text: RichText,
  faq: ({ p }) => <Faq items={p.items} title={p.title} />,
};

export default function Sections({ sections }: { sections: Section[] }) {
  return <>{sections.map((s) => { const C = REGISTRY[s.type]; return C ? <C key={s.id} p={s.props} /> : null; })}</>;
}
