import type { Metadata } from "next";
import Link from "next/link";
import Image from "@/components/CmsImage";
import { formatINR } from "@apexora/shared";
import { getDepartures } from "@/lib/api";
import type { PublicDeparture } from "@/lib/types";
import { Chips, EmptyState, PageHeader } from "@/components/ui/PageHeader";

export const metadata: Metadata = {
  title: "Fixed departures — group tours",
  description: "Ready-made group tours with fixed dates: seats left, prices and itineraries.",
};

const ALL_LIMIT = 200;
type Search = { destination?: string; month?: string };

const utc = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`);
const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => utc(iso).toLocaleDateString("en-IN", { ...o, timeZone: "UTC" });
const monthKey = (iso: string) => iso.slice(0, 7);
const monthName = (key: string) => fmt(`${key}-01`, { month: "long", year: "numeric" });

function Seats({ d }: { d: PublicDeparture }) {
  if (d.status === "sold_out" || d.seats_left === 0) return <span className="rounded-full bg-line px-3 py-1 text-[12px] font-bold text-muted">Sold out</span>;
  if (d.status === "few_left")
    return <span className="rounded-full bg-gold px-3 py-1 text-[12px] font-bold text-night">{d.seats_left != null ? `Only ${d.seats_left} seats left` : "Few seats left"}</span>;
  return <span className="rounded-full bg-navy px-3 py-1 text-[12px] font-bold text-gold2">{d.seats_left != null ? `${d.seats_left} seats left` : "Seats available"}</span>;
}

function DepartureCard({ d }: { d: PublicDeparture }) {
  const p = d.package;
  const soldOut = d.status === "sold_out" || d.seats_left === 0;
  const save = d.market_price_paise && d.from_price_paise && d.market_price_paise > d.from_price_paise ? d.market_price_paise - d.from_price_paise : 0;
  return (
    <article className={`flex flex-col overflow-hidden rounded-[22px] bg-white ring-1 ring-line sm:flex-row ${soldOut ? "opacity-70" : ""}`}>
      <div className="relative h-[120px] shrink-0 bg-navy sm:h-auto sm:w-[34%]">
        {(p.card_url || p.hero_url) && <Image src={(p.card_url || p.hero_url)!} alt="" fill sizes="(max-width:640px) 100vw, 220px" className="object-cover" />}
        <div className="absolute bottom-0 left-0 bg-gradient-to-t from-night/90 to-transparent p-3 text-center text-ivory sm:inset-x-0">
          <p className="font-serif text-[34px] leading-none">{fmt(d.start_date, { day: "2-digit" })}</p>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-gold2">{fmt(d.start_date, { month: "short" })}</p>
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col p-5">
        <div className="flex flex-wrap items-center gap-2"><Seats d={d} />
          {p.offer_active && p.offer_label && <span className="rounded-full bg-night px-3 py-1 text-[12px] font-bold text-gold2">{p.offer_label}</span>}</div>
        <h3 className="mt-3 text-[24px] leading-tight text-ink sm:text-[26px]">{p.title}</h3>
        <p className="mt-1 text-[14px] font-bold text-navy">
          {fmt(d.start_date, { day: "numeric", month: "short" })} – {fmt(d.end_date, { day: "numeric", month: "short", year: "numeric" })}
          <span className="font-normal text-muted"> · {p.nights}N / {p.days}D{p.flights_included ? " · flights incl." : ""}</span>
        </p>
        <div className="mt-auto flex items-end justify-between gap-3 pt-4">
          <div>
            {save > 0 && <p className="text-[12px] text-muted"><s>{formatINR(d.market_price_paise)}</s></p>}
            <p className="price text-[24px] leading-none text-navy">{d.from_price_paise ? formatINR(d.from_price_paise) : "On request"}
              {d.from_price_paise ? <span className="ml-1 text-[12px] font-normal text-muted">/ person</span> : null}</p>
          </div>
          <Link href={`/packages/${p.slug}?departure=${d.id}#customise`} className="text-[14px] font-bold text-gold hover:underline">
            {soldOut ? "See trip" : "View & book"} →<span className="sr-only"> {p.title}, {fmt(d.start_date, { day: "numeric", month: "long" })}</span>
          </Link>
        </div>
      </div>
    </article>
  );
}

export default async function FixedDeparturesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const destination = sp.destination || undefined;
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month : undefined;
  const [list, all] = await Promise.all([getDepartures({ destination, month }), getDepartures({ limit: ALL_LIMIT })]);
  const deps = list ?? [];

  const dests = new Map<string, string>();
  const months = new Set<string>();
  for (const d of all ?? []) {
    if (d.package.destination_slug) dests.set(d.package.destination_slug, d.package.destination_name ?? d.package.destination_slug);
    months.add(monthKey(d.start_date));
  }
  const href = (p: Partial<Search>) => {
    const next = { destination, month, ...p };
    const q = new URLSearchParams();
    if (next.destination) q.set("destination", next.destination);
    if (next.month) q.set("month", next.month);
    const s = q.toString();
    return s ? `/fixed-departures?${s}` : "/fixed-departures";
  };
  const groups = new Map<string, PublicDeparture[]>();
  for (const d of deps) groups.set(monthKey(d.start_date), [...(groups.get(monthKey(d.start_date)) ?? []), d]);

  return (
    <>
      <PageHeader eyebrow="Fixed departures" title="Group tours with fixed dates"
        intro="Ready-made journeys with a tour manager — pick a date, we handle the rest." backdrop="/img/band-europe-1341.webp">
        <Chips label="Destination" active={destination ?? ""}
          items={[{ key: "", label: "All", href: href({ destination: undefined }) },
            ...[...dests].map(([slug, name]) => ({ key: slug, label: name, href: href({ destination: slug }) }))]} />
        <Chips label="Month" active={month ?? ""}
          items={[{ key: "", label: "Any month", href: href({ month: undefined }) },
            ...[...months].sort().map((m) => ({ key: m, label: monthName(m), href: href({ month: m }) }))]} />
      </PageHeader>
      <div className="wrap py-16">
        {deps.length ? [...groups].map(([key, items]) => (
          <section key={key} className="mb-14" aria-labelledby={`m-${key}`}>
            <h2 id={`m-${key}`} className="mb-6 text-[clamp(32px,4vw,48px)]">{monthName(key)}</h2>
            <div className="grid gap-5 md:grid-cols-2">{items.map((d) => <DepartureCard key={d.id} d={d} />)}</div>
          </section>
        )) : (
          <EmptyState title="No dates match yet" text="Try another month or destination — or ask us to open a date for your group."
            href={destination || month ? "/fixed-departures" : "/plan-my-trip"} cta={destination || month ? "Show all dates" : "Plan my trip"} />
        )}
      </div>
    </>
  );
}
