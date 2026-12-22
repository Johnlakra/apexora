"use client";
import Image from "@/components/CmsImage";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { formatINR, previewTotal, resolveOptions } from "@apexora/shared";
import type { Breakdown, PackageDetail, Stop } from "@/lib/types";
import { postJSON } from "@/lib/client-api";
import EnquiryForm from "@/components/EnquiryForm";
import Dialog, { CloseButton } from "@/components/ui/Dialog";
import { useIdempotencyKey, useSubmitLock } from "@/lib/useSubmitLock";

const ItineraryMap = dynamic(() => import("@/components/map/ItineraryMap"), {
  ssr: false, loading: () => <div className="h-full w-full animate-pulse bg-navy" />,
});

const CLASS_LABEL: Record<number, string> = { 3: "3★ Comfort", 4: "4★ Premium", 5: "5★ Luxury" };

export default function PackageExperience({ pkg }: { pkg: PackageDetail }) {
  const classes = pkg.prices.map((p) => p.hotel_class);
  const [hotelClass, setHotelClass] = useState(classes.includes(4) ? 4 : classes[0]);
  const [adults, setAdults] = useState(2);
  const [childAges, setChildAges] = useState<number[]>([]);
  const [departureId, setDepartureId] = useState<number | null>(null);
  const [selected, setSelected] = useState<Set<string>>(() => resolveOptions(pkg.options));
  const [server, setServer] = useState<Breakdown | null>(null);
  const [priceErr, setPriceErr] = useState<string | null>(null);
  const [activeStop, setActiveStop] = useState<number | null>(null);
  const [modal, setModal] = useState<null | "enquire" | "pdf">(null);
  // One lock + key for the enquiry modal, kept here so closing/reopening the modal can't create a second lead.
  const enquiryLock = useSubmitLock();
  const enquiryKey = useIdempotencyKey();
  const closeModal = useCallback(() => { if (!enquiryLock.isLocked) setModal(null); }, [enquiryLock.isLocked]);

  // /packages/x?departure=123 (from /fixed-departures) preselects that date. Read after mount so the page stays static.
  useEffect(() => {
    const id = Number(new URLSearchParams(window.location.search).get("departure"));
    if (id && pkg.departures.some((d) => d.id === id && d.status !== "sold_out")) setDepartureId(id);
  }, [pkg.departures]);

  const selection = useMemo(() => ({
    package_slug: pkg.slug, hotel_class: hotelClass, adults, child_ages: childAges, options: [...selected], departure_id: departureId,
  }), [pkg.slug, hotelClass, adults, childAges, selected, departureId]);

  const preview = previewTotal(pkg.prices, pkg.options, selection);
  useEffect(() => {
    // Abort the previous request when the selection changes, so a slow older answer never overwrites a newer one.
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try { setServer(await postJSON<Breakdown>("/public/price-quote", selection, { signal: ctrl.signal })); setPriceErr(null); }
      catch (e) { if ((e as Error).name !== "AbortError") setPriceErr((e as Error).message); }
    }, 300);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [selection]);

  const stops: Stop[] = useMemo(() => {
    const extra = pkg.options.filter((o) => selected.has(o.key) && o.adds_stop)
      .map((o, i) => ({ order: 1000 + i, city: o.adds_stop!.city, lat: o.adds_stop!.lat, lng: o.adds_stop!.lng, nights: o.adds_stop!.nights, optional: true }));
    return [...pkg.stops, ...extra];
  }, [pkg.stops, pkg.options, selected]);

  function toggle(key: string) {
    const opt = pkg.options.find((o) => o.key === key)!;
    setSelected((prev) => {
      const next = new Set(prev);
      if (opt.group_key) {
        pkg.options.filter((o) => o.group_key === opt.group_key).forEach((o) => next.delete(o.key));
        next.add(key);
      } else next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  }

  // fly map as days scroll into view
  const dayRefs = useRef<Map<number, HTMLElement>>(new Map());
  useEffect(() => {
    const io = new IntersectionObserver((entries) => {
      const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (vis) setActiveStop(Number((vis.target as HTMLElement).dataset.stop) || null);
    }, { rootMargin: "-35% 0px -55% 0px" });
    dayRefs.current.forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, []);
  const onSelect = useCallback((order: number) => {
    const day = pkg.itinerary.find((d) => d.stop_order === order);
    if (day) dayRefs.current.get(day.day_number)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [pkg.itinerary]);

  const total = server?.total_paise ?? preview;
  const row = pkg.prices.find((p) => p.hotel_class === hotelClass);
  const stopName = (o?: number | null) => pkg.stops.find((s) => s.order === o)?.city;
  const groups = useMemo(() => {
    const g = new Map<string, typeof pkg.options>();
    pkg.options.forEach((o) => g.set(o.group_key ?? o.key, [...(g.get(o.group_key ?? o.key) ?? []), o]));
    return [...g.values()];
  }, [pkg.options]);

  return (
    <div className="wrap grid gap-12 py-16 lg:grid-cols-[1fr_400px]">
      <div className="min-w-0">
        {/* Map + day by day */}
        <section aria-labelledby="route-h">
          <p className="eyebrow">Your route</p>
          <h2 id="route-h" className="mt-3 text-[clamp(36px,5vw,60px)]">See where you&apos;ll go</h2>
          <div className="relative z-10 mt-8 h-[46vh] min-h-[320px] lg:sticky lg:top-[84px] overflow-hidden rounded-[24px] bg-navy shadow-xl lg:h-[420px]">
            <ItineraryMap stops={stops} activeStop={activeStop} onSelect={onSelect} />
          </div>
          <ol className="mt-10 space-y-4">
            {pkg.itinerary.map((d) => {
              const dayOpts = pkg.options.filter((o) => o.day_number === d.day_number && selected.has(o.key) && !o.default_selected);
              return (
                <li key={d.day_number} ref={(n) => { if (n) dayRefs.current.set(d.day_number, n); }} data-stop={d.stop_order ?? ""}
                  className={`rounded-[20px] border p-6 transition-colors ${activeStop === d.stop_order ? "border-gold bg-white" : "border-line bg-white/60"}`}>
                  <div className="flex flex-wrap items-center gap-3 text-[12px] font-bold uppercase tracking-[0.22em] text-gold">
                    <span>Day {String(d.day_number).padStart(2, "0")}</span>{stopName(d.stop_order) && <span className="text-muted">· {stopName(d.stop_order)}</span>}
                    <span className="ml-auto flex gap-1.5" aria-label="Meals">
                      {(["B", "L", "D"] as const).map((m, i) => {
                        const on = [d.meal_b, d.meal_l, d.meal_d][i];
                        return <span key={m} title={["Breakfast", "Lunch", "Dinner"][i] + (on ? " included" : " not included")}
                          className={`grid h-6 w-6 place-items-center rounded-full text-[11px] ${on ? "bg-navy text-gold2" : "border border-line text-soft"}`}>{m}</span>;
                      })}
                    </span>
                  </div>
                  <h3 className="mt-3 text-[28px]">{d.title}</h3>
                  {d.image_url && (
                    <div className="relative mt-4 aspect-[16/9] overflow-hidden rounded-[14px] bg-navy">
                      <Image src={d.image_url} alt={d.title} fill sizes="(max-width:1024px) 92vw, 560px" className="object-cover" />
                    </div>
                  )}
                  {d.description && <p className="mt-2 text-muted">{d.description}</p>}
                  {d.meal_note && <p className="mt-2 text-[13px] italic text-muted">{d.meal_note}</p>}
                  {dayOpts.map((o) => <p key={o.key} className="mt-3 inline-flex rounded-full bg-gold/15 px-3 py-1 text-[13px] font-bold text-navy">Added: {o.label}</p>)}
                </li>
              );
            })}
          </ol>
        </section>

        {/* Hotels */}
        <section className="mt-20" aria-labelledby="stay-h">
          <p className="eyebrow">Where you&apos;ll stay</p>
          <h2 id="stay-h" className="mt-3 text-[48px]">{CLASS_LABEL[hotelClass] ?? `${hotelClass}★`} hotels</h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {pkg.stops.map((s) => {
              const h = pkg.hotels.find((x) => x.stop_order === s.order && x.hotel_class === hotelClass);
              return h ? (
                <div key={s.order} className="rounded-[18px] border border-line bg-white p-5">
                  <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-gold">{s.city} · {s.nights} {s.nights === 1 ? "night" : "nights"}</p>
                  <p className="mt-2 font-serif text-[22px]">{h.name}{h.or_similar && <span className="font-sans text-[13px] text-muted"> or similar</span>}</p>
                  <p className="text-[14px] text-muted">{[h.room_type, h.board].filter(Boolean).join(" · ")}</p>
                </div>
              ) : null;
            })}
          </div>
        </section>
      </div>

      {/* Sticky price rail */}
      <aside id="customise" className="scroll-mt-24 lg:sticky lg:top-[96px] lg:self-start" aria-label="Customise and price">
        <div className="rounded-[26px] bg-night p-7 text-ivory shadow-2xl">
          {row && row.market_price_paise > row.selling_price_paise && (
            <p className="text-[14px] text-soft">Market price <span className="price font-normal line-through">{formatINR(row.market_price_paise)}</span>
              <span className="price ml-2 rounded-full bg-gold px-2 py-0.5 text-[11px] text-night">Save {formatINR(row.market_price_paise - row.selling_price_paise)}</span></p>
          )}
          <p className="price mt-2 text-[44px] leading-none text-gold2">{formatINR(row?.selling_price_paise)}</p>
          <p className="text-[13px] text-soft">per adult, twin sharing</p>

          <fieldset className="mt-6">
            <legend className="text-[12px] font-bold uppercase tracking-[0.2em] text-gold2">Hotel class</legend>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {classes.map((c) => (
                <button key={c} type="button" onClick={() => setHotelClass(c)} aria-pressed={hotelClass === c}
                  className={`rounded-xl border px-2 py-2.5 text-[13px] font-bold ${hotelClass === c ? "border-gold bg-gold text-night" : "border-gold2/25 text-ivory/85 hover:border-gold2/60"}`}>{c}★</button>
              ))}
            </div>
          </fieldset>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <Counter label="Adults" value={adults} min={1} max={12} onChange={setAdults} />
            <Counter label="Children" value={childAges.length} min={0} max={6}
              onChange={(n) => setChildAges((a) => (n > a.length ? [...a, 8] : a.slice(0, n)))} />
          </div>
          {childAges.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {childAges.map((age, i) => (
                <label key={i} className="text-[12px] text-soft">Child {i + 1} age
                  <select value={age} onChange={(e) => setChildAges((a) => a.map((x, j) => (j === i ? Number(e.target.value) : x)))}
                    className="ml-1 rounded-lg bg-navy px-2 py-1 text-ivory">{Array.from({ length: 18 }, (_, n) => <option key={n}>{n}</option>)}</select>
                </label>
              ))}
            </div>
          )}

          {pkg.departures.length > 0 && (
            <label className="mt-5 block text-[12px] font-bold uppercase tracking-[0.2em] text-gold2">Departure
              <select value={departureId ?? ""} onChange={(e) => setDepartureId(e.target.value ? Number(e.target.value) : null)}
                className="mt-2 w-full rounded-xl bg-navy px-3 py-3 text-[14px] font-normal normal-case tracking-normal text-ivory [font-variant-numeric:lining-nums_tabular-nums]">
                <option value="">Flexible / not decided</option>
                {pkg.departures.map((d) => (
                  <option key={d.id} value={d.id} disabled={d.status === "sold_out"}>
                    {new Date(d.start_date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                    {d.status === "few_left" ? " · few seats" : d.status === "sold_out" ? " · sold out" : ""}
                    {d.price_delta_paise ? ` (${formatINR(d.price_delta_paise, { sign: true })})` : ""}
                  </option>
                ))}
              </select>
            </label>
          )}

          {groups.length > 0 && (
            <fieldset className="mt-6">
              <legend className="text-[12px] font-bold uppercase tracking-[0.2em] text-gold2">Make it yours</legend>
              <ul className="mt-2 space-y-2">
                {groups.map((g) => g.map((o) => {
                  const on = selected.has(o.key);
                  return (
                    <li key={o.key}>
                      <button type="button" onClick={() => toggle(o.key)} aria-pressed={on}
                        className={`flex w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-left text-[14px] ${on ? "border-gold bg-gold/10" : "border-gold2/20 hover:border-gold2/50"}`}>
                        <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center ${o.group_key ? "rounded-full" : "rounded-md"} border ${on ? "border-gold bg-gold text-night" : "border-gold2/50"}`}>{on ? "✓" : ""}</span>
                        <span className="flex-1">{o.label}{o.day_number ? <span className="text-soft"> · Day {o.day_number}</span> : null}</span>
                        <span className={`text-gold2 ${o.default_selected ? "" : "price"}`}>{o.default_selected ? "Included" : formatINR(o.price_adult_paise, { sign: true })}</span>
                      </button>
                    </li>
                  );
                }))}
              </ul>
            </fieldset>
          )}

          <div className="mt-6 border-t border-gold2/15 pt-5">
            <div className="flex items-baseline justify-between">
              <span className="text-[14px] text-soft">Your price{server ? "" : " (estimate)"}</span>
              <span className="price text-[36px] text-ivory">{formatINR(total)}</span>
            </div>
            {server && server.tcs_paise > 0 && <p className="mt-1 text-right text-[12px] text-soft">incl. <span className="price font-normal">{formatINR(server.tcs_paise)}</span> TCS (2%, adjustable in ITR)</p>}
            {server && server.savings_paise > 0 && <p className="text-right text-[12px] text-gold2">You save <span className="price">{formatINR(server.savings_paise)}</span> vs market price</p>}
            {priceErr && <p className="mt-2 text-[13px] text-red-300">{priceErr}</p>}
          </div>
          <div className="mt-6 grid gap-3">
            <button type="button" className="btn w-full" onClick={() => setModal("pdf")}>Download my itinerary (PDF)</button>
            <button type="button" className="btn btn-ghost w-full" onClick={() => setModal("enquire")}>Enquire / reserve</button>
            <a href={`/brochure/${pkg.slug}`} target="_blank" rel="noopener"
              className="inline-flex items-center justify-center gap-2 text-[14px] font-bold text-gold2 underline-offset-4 hover:underline">
              Brochure — one page to share <span aria-hidden="true">↗</span></a>
          </div>
        </div>
      </aside>

      {/* Mobile: the price and the main action stay in reach while reading the itinerary. */}
      <div className="apx-mobilebar fixed inset-x-0 bottom-0 z-40 flex items-center justify-between gap-3 border-t border-gold2/20 bg-night/95 px-4 py-3 text-ivory backdrop-blur lg:hidden">
        <a href="#customise" className="min-w-0">
          <span className="price block text-[20px] leading-tight text-gold2">{formatINR(total)}</span>
          <span className="block text-[12px] text-soft">{server ? "your price" : "estimate"} · customise ↑</span>
        </a>
        <button type="button" className="btn min-h-[48px] px-5 text-[14px]" onClick={() => setModal("pdf")}>Get my PDF</button>
      </div>

      {modal && (
        <Dialog labelledBy="modal-h" onClose={closeModal} canClose={!enquiryLock.isLocked}>
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="eyebrow">{pkg.title}</p>
              <h2 id="modal-h" className="mt-2 text-[36px]">{modal === "pdf" ? "Where should we send it?" : "Talk to a travel advisor"}</h2>
              <p className="mt-1 text-[14px] text-muted">{CLASS_LABEL[hotelClass]} · {adults} adult{adults > 1 ? "s" : ""}{childAges.length ? ` · ${childAges.length} child` : ""} · <span className="price font-normal">{formatINR(total)}</span></p>
            </div>
            <CloseButton onClick={closeModal} disabled={enquiryLock.isLocked} />
          </div>
          <div className="mt-6"><EnquiryForm source={modal === "pdf" ? "package_pdf" : "website_form"} selection={selection} compact={modal === "pdf"}
            submitLabel={modal === "pdf" ? "Create my itinerary PDF" : "Request a call back"} lock={enquiryLock} getIdempotencyKey={enquiryKey} /></div>
        </Dialog>
      )}
    </div>
  );
}

function Counter({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  return (
    <div>
      <p className="text-[12px] font-bold uppercase tracking-[0.2em] text-gold2">{label}</p>
      <div className="mt-2 flex items-center justify-between rounded-xl border border-gold2/25 px-2 py-1.5">
        <button type="button" aria-label={`Fewer ${label}`} onClick={() => onChange(Math.max(min, value - 1))} className="h-8 w-8 rounded-lg text-xl text-gold2 hover:bg-white/5">−</button>
        <span className="font-bold" aria-live="polite">{value}</span>
        <button type="button" aria-label={`More ${label}`} onClick={() => onChange(Math.min(max, value + 1))} className="h-8 w-8 rounded-lg text-xl text-gold2 hover:bg-white/5">+</button>
      </div>
    </div>
  );
}
