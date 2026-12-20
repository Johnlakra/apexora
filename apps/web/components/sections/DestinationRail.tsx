"use client";
import Link from "next/link";
import Image from "@/components/CmsImage";
import { useEffect, useRef, useState } from "react";

/** "Where will you go next?" — pinned horizontal gallery on desktop (GSAP), swipe rail on mobile. */
export default function DestinationRail({ p }: { p: Record<string, any> }) {
  const [tab, setTab] = useState<"all" | "international" | "domestic">("all");
  const wrap = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const list = (p.destinations ?? []).filter((d: any) => tab === "all" || (tab === "international") === d.is_international);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px) and (prefers-reduced-motion: no-preference)");
    if (!mq.matches || !wrap.current || !track.current) return;
    let ctx: any;
    let cancelled = false; // unmounted / tab changed before GSAP finished loading
    (async () => {
      const { gsap } = await import("gsap");
      const { ScrollTrigger } = await import("gsap/ScrollTrigger");
      if (cancelled || !wrap.current || !track.current) return;
      gsap.registerPlugin(ScrollTrigger);
      ctx = gsap.context(() => {
        const dist = () => track.current!.scrollWidth - window.innerWidth + 80;
        gsap.to(track.current, { x: () => -dist(), ease: "none",
          scrollTrigger: { trigger: wrap.current, pin: true, scrub: 0.6, end: () => `+=${dist()}`, invalidateOnRefresh: true } });
      }, wrap);
    })();
    return () => { cancelled = true; ctx?.revert(); };
  }, [tab]);

  // GSAP `pin` wraps the pinned node in a .pin-spacer div. Pin an inner div, never the node React
  // inserts/removes itself: otherwise unmounting (client navigation) calls removeChild on the wrong
  // parent and throws "The node to be removed is not a child of this node".
  return (
    <section className="bg-night text-ivory">
    <div ref={wrap} className="overflow-hidden py-24 lg:flex lg:h-[100svh] lg:flex-col lg:justify-center lg:py-0">
      <div className="wrap flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div>
          {p.eyebrow && <p className="eyebrow">{p.eyebrow}</p>}
          <h2 className="mt-4 text-[clamp(42px,6vw,84px)] text-ivory">{p.title}</h2>
          {p.subtitle && <p className="mt-3 text-soft">{p.subtitle}</p>}
        </div>
        <div role="tablist" className="flex gap-2 rounded-full border border-gold2/25 p-1">
          {(["all", "international", "domestic"] as const).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
              className={`rounded-full px-5 py-2 text-[13px] font-bold capitalize transition ${tab === t ? "bg-gold text-night" : "text-gold2 hover:bg-white/5"}`}>
              {t === "domestic" ? "India" : t}
            </button>
          ))}
        </div>
      </div>
      <div ref={track} className="mt-12 flex snap-x gap-5 overflow-x-auto px-5 pb-4 md:px-10 lg:overflow-visible lg:px-14 [scrollbar-width:none]">
        {list.map((d: any) => (
          <Link key={d.slug} href={`/destinations/${d.slug}`}
            className="group relative aspect-[3/4] w-[72vw] shrink-0 snap-start overflow-hidden rounded-[24px] sm:w-[340px]">
            {d.card_url && <Image src={d.card_url} alt={d.name} fill sizes="340px" className="object-cover transition-transform duration-[1.4s] group-hover:scale-110" />}
            <div className="absolute inset-0 bg-gradient-to-t from-night/90 via-night/10 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-6">
              <p className="text-[11px] font-bold uppercase tracking-[0.28em] text-gold2">{d.is_international ? d.country : "India"}</p>
              <h3 className="mt-2 text-[36px] text-ivory">{d.name}</h3>
              <p className="mt-1 text-[14px] text-ivory/75">{d.tagline}</p>
              <p className="mt-4 text-[13px] font-bold text-gold2">{d.package_count ? `${d.package_count} journey${d.package_count > 1 ? "s" : ""} →` : "Enquire →"}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
    </section>
  );
}
