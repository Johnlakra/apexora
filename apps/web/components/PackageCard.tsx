import Link from "next/link";
import Image from "@/components/CmsImage";
import { formatINR } from "@apexora/shared";
import type { PackageCard as P } from "@/lib/types";

export default function PackageCard({ p, priority = false }: { p: P; priority?: boolean }) {
  const save = p.market_price_paise && p.starting_price_paise ? p.market_price_paise - p.starting_price_paise : 0;
  return (
    <Link href={`/packages/${p.slug}`} className="card-lift group block overflow-hidden rounded-[22px] bg-white shadow-[0_1px_0_var(--color-line)] ring-1 ring-line/70">
      <div className="relative aspect-[4/3] overflow-hidden">
        {p.card_url && <Image src={p.card_url} alt={p.title} fill sizes="(max-width:768px) 100vw, 33vw" priority={priority}
          className="object-cover transition-transform duration-[1.2s] group-hover:scale-105" />}
        <div className="absolute inset-0 bg-gradient-to-t from-night/70 via-transparent" />
        <div className="absolute left-4 top-4 flex flex-wrap gap-2">
          {p.offer_active && p.offer_label && <span className="rounded-full bg-night px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-gold2 ring-1 ring-gold2/60">{p.offer_label}</span>}
          {p.flights_included && <span className="rounded-full bg-ivory/90 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-navy">Flights incl.</span>}
          {save > 0 && <span className="price rounded-full bg-gold px-3 py-1 text-[11px] uppercase tracking-wider text-night">Save {formatINR(save)}</span>}
        </div>
        <p className="absolute bottom-4 left-5 text-[12px] font-bold uppercase tracking-[0.24em] text-gold2">{p.nights}N / {p.days}D · {p.destination_name}</p>
      </div>
      <div className="p-6">
        <h3 className="text-[28px] text-ink">{p.title}</h3>
        <p className="mt-2 line-clamp-2 text-[14px] text-muted">{p.route}</p>
        <div className="mt-5 flex items-end justify-between border-t border-line pt-4">
          <div>
            {p.market_price_paise && save > 0 && <p className="price text-[13px] font-normal text-muted line-through">{formatINR(p.market_price_paise)}</p>}
            <p className="price text-[26px] leading-none text-navy">{formatINR(p.starting_price_paise)}<span className="ml-1 text-[12px] font-normal text-muted">/ person</span></p>
          </div>
          <span className="text-[13px] font-bold text-gold group-hover:underline">View journey →</span>
        </div>
      </div>
    </Link>
  );
}
