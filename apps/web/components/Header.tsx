"use client";
import Link from "next/link";
import Image from "@/components/CmsImage";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import type { SiteData } from "@/lib/types";

export default function Header({ site }: { site: SiteData | null }) {
  const [solid, setSolid] = useState(false);
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => {
    const on = () => setSolid(window.scrollY > 40);
    on(); window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => { document.documentElement.style.overflow = open ? "hidden" : ""; }, [open]);
  if (path.startsWith("/print") || path.startsWith("/brochure")) return null;
  // Pages that open on a light background (no dark hero) need the solid header from the start,
  // otherwise the ivory logo and menu are invisible against the page.
  const lightTop = /^\/(itinerary|policies)(\/|$)/.test(path);
  const isSolid = solid || lightTop;
  const banner = site?.banners.find((b) => b.placement === "top_bar");
  return (
    <>
      <BannerHeight on={!!banner} />
      {banner && (
        <div id="apx-banner" className="relative z-[61] bg-gold px-4 py-2 text-center text-[13px] font-bold text-night">
          {banner.link ? <Link href={banner.link} className="underline-offset-4 hover:underline">{banner.title}</Link> : banner.title}
        </div>
      )}
      <header className={`fixed inset-x-0 top-0 z-60 transition-all duration-500 ${isSolid || open ? "bg-night/88 shadow-[0_1px_0_rgba(231,207,154,.14)] backdrop-blur-xl" : ""} ${banner && !solid ? "top-[36px]" : ""}`}>
        <div className="wrap flex h-[76px] items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 text-ivory" aria-label="Apexora Holidays home">
            <Image src={site?.settings.company.mark_url || "/brand/mark.png"} fallbackSrc="/brand/mark.png" alt="" width={80} height={41} className="h-9 w-auto" priority />
            <span className="font-serif text-[25px] font-semibold leading-none">Apexora<span className="ml-1.5 align-middle text-[10px] tracking-[0.34em] text-gold2">HOLIDAYS</span></span>
          </Link>
          <nav aria-label="Primary" className="hidden items-center gap-8 lg:flex">
            {site?.navigation.map((r) => (
              <div key={r.key} className="group relative">
                <Link href={`/destinations?region=${r.key}`} className="py-2 text-[15px] text-ivory/90 hover:text-gold2">{r.name}</Link>
                <div className="invisible absolute left-1/2 top-full w-[320px] -translate-x-1/2 translate-y-2 rounded-2xl border border-gold2/15 bg-night/95 p-3 opacity-0 shadow-2xl backdrop-blur-xl transition-all duration-300 group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:visible group-hover:translate-y-0 group-hover:opacity-100">
                  {r.destinations.map((d) => (
                    <Link key={d.slug} href={`/destinations/${d.slug}`} className="block rounded-xl px-3 py-2 text-[15px] text-ivory/85 hover:bg-white/5 hover:text-gold2">{d.name}</Link>
                  ))}
                </div>
              </div>
            ))}
            <Link href="/fixed-departures" className="text-[15px] text-ivory/90 hover:text-gold2">Group tours</Link>
            <Link href="/offers" className="text-[15px] text-ivory/90 hover:text-gold2">Offers</Link>
            <Link href="/char-dham-2027" className="text-[15px] text-ivory/90 hover:text-gold2">Char Dham 2027</Link>
            <Link href="/about" className="text-[15px] text-ivory/90 hover:text-gold2">About</Link>
          </nav>
          <div className="flex items-center gap-3">
            <Link href="/plan-my-trip" className="btn hidden min-h-[44px] px-5 text-[14px] sm:inline-flex">Plan my trip</Link>
            <button onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? "Close menu" : "Open menu"}
              className="grid h-12 w-12 place-items-center rounded-full border border-gold2/45 text-gold2 lg:hidden">
              <span className="relative block h-3 w-5">
                <span className={`absolute left-0 top-0 h-[1.6px] w-5 bg-current transition-transform ${open ? "translate-y-[5px] rotate-45" : ""}`} />
                <span className={`absolute bottom-0 right-0 h-[1.6px] bg-current transition-all ${open ? "w-5 -translate-y-[5px] -rotate-45" : "w-3"}`} />
              </span>
            </button>
          </div>
        </div>
        {open && (
          <div className="h-[calc(100dvh-76px)] overflow-y-auto bg-night px-6 pb-10 lg:hidden">
            {site?.navigation.map((r) => (
              <div key={r.key} className="border-b border-gold2/10 py-5">
                <p className="eyebrow mb-3">{r.name}</p>
                <div className="grid grid-cols-2 gap-1">
                  {r.destinations.map((d) => (
                    <Link key={d.slug} href={`/destinations/${d.slug}`} className="py-2 font-serif text-2xl text-ivory">{d.name}</Link>
                  ))}
                </div>
              </div>
            ))}
            <Link href="/fixed-departures" className="block border-b border-gold2/10 py-4 font-serif text-2xl text-ivory">Group tours (fixed dates)</Link>
            <Link href="/offers" className="block border-b border-gold2/10 py-4 font-serif text-2xl text-ivory">Special offers</Link>
            <Link href="/reviews" className="block border-b border-gold2/10 py-4 font-serif text-2xl text-ivory">Traveller reviews</Link>
            <Link href="/char-dham-2027" className="block py-4 font-serif text-2xl text-gold2">Char Dham 2027</Link>
            <Link href="/plan-my-trip" className="btn mt-4 w-full">Plan my trip</Link>
          </div>
        )}
      </header>
    </>
  );
}

/** Tells full-screen heroes how tall the top banner is (CSS var --apx-banner), so banner + hero = one screen. */
function BannerHeight({ on }: { on: boolean }) {
  const ro = useRef<ResizeObserver | null>(null);
  useEffect(() => {
    const root = document.documentElement;
    const el = document.getElementById("apx-banner");
    if (!on || !el) { root.style.removeProperty("--apx-banner"); root.removeAttribute("data-banner"); return; }
    root.setAttribute("data-banner", "");
    const set = () => root.style.setProperty("--apx-banner", `${el.offsetHeight}px`);
    set(); ro.current = new ResizeObserver(set); ro.current.observe(el);
    return () => { ro.current?.disconnect(); root.style.removeProperty("--apx-banner"); root.removeAttribute("data-banner"); };
  }, [on]);
  // first paint, before the script runs: a one-line banner is 36px
  return on ? <style>{":root{--apx-banner:36px}"}</style> : null;
}
