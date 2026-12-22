import Link from "next/link";
import Image from "@/components/CmsImage";
import type { Testimonial } from "@/lib/types";
import PhotoStrip from "./PhotoStrip";

const MAX_STARS = 5;

export function monthLabel(m?: string | null): string | null {
  if (!m) return null;
  const d = new Date(`${m.slice(0, 7)}-01T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? m : d.toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
}

export function Stars({ rating }: { rating: number }) {
  const r = Math.max(0, Math.min(MAX_STARS, Math.round(rating || 0)));
  return (
    <p className="text-[17px] tracking-[0.12em]" role="img" aria-label={`${r} out of ${MAX_STARS} stars`}>
      <span className="text-gold">{"★".repeat(r)}</span><span className="text-line">{"★".repeat(MAX_STARS - r)}</span>
    </p>
  );
}

/** One review: traveller photo, stars, quote, trip + month, and the trip photo strip. */
export default function ReviewCard({ t, showTripLink = true }: { t: Testimonial; showTripLink?: boolean }) {
  const trip = t.package_title || t.trip;
  const when = monthLabel(t.travel_month);
  const photos = t.photos ?? [];
  return (
    <figure className="flex h-full flex-col rounded-[22px] bg-ivory p-7 ring-1 ring-line" data-reveal>
      <div className="flex items-center gap-4">
        {t.image_url ? (
          <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full ring-2 ring-gold/60">
            <Image src={t.image_url} alt={t.name} fill sizes="56px" className="object-cover" />
          </span>
        ) : (
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-navy font-serif text-[24px] text-gold2" aria-hidden="true">
            {t.name.trim().charAt(0).toUpperCase()}
          </span>
        )}
        <div className="min-w-0">
          <p className="font-bold text-ink">{t.name}{t.city ? <span className="font-normal text-muted">, {t.city}</span> : null}</p>
          <Stars rating={t.rating} />
        </div>
      </div>
      <blockquote className="mt-5 flex-1 font-serif text-[22px] leading-snug text-ink">“{t.quote}”</blockquote>
      {(trip || when) && (
        <figcaption className="mt-4 text-[13px] font-bold uppercase tracking-[0.14em] text-navy">
          {trip && showTripLink && t.package_slug ? <Link href={`/packages/${t.package_slug}`} className="hover:underline">{trip}</Link> : trip}
          {trip && when ? " · " : ""}{when}
        </figcaption>
      )}
      <PhotoStrip photos={photos} caption={`${t.name}${trip ? ` — ${trip}` : ""}`} />
    </figure>
  );
}
