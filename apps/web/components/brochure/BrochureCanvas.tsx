"use client";
import { forwardRef, useImperativeHandle, useLayoutEffect, useRef } from "react";
import {
  BedDouble, Binoculars, CarFront, Globe, Mail, Phone, Plane, ShieldCheck, Stamp, UserCheck, UtensilsCrossed, type LucideIcon,
} from "lucide-react";
import { formatINR } from "@apexora/shared";
import { BROCHURE_FORMATS, type BrochureData, type BrochureFormat, type InclusionKey } from "@/lib/brochure";
import { brochureImageSrc } from "@/lib/brochure-image";

const ICONS: Record<InclusionKey, LucideIcon> = {
  flights: Plane, hotels: BedDouble, transfers: CarFront, sightseeing: Binoculars, meals: UtensilsCrossed,
  visa: Stamp, insurance: ShieldCheck, tour_manager: UserCheck,
};

// Body text never shrinks below its base size (≈22 px on the 1080 px post — readable on a phone at 1/3 scale).
// Long trips are shortened instead; short trips let the type grow into the free space.
const FIT_STEP = 0.03;
const MAX_FIT = 1.25;
const TITLE_MIN = 0.4;
const TITLE_LINES = 2;
const MIN_DEPARTURES = 2;
const MIN_HIGHLIGHTS = 3;
const MIN_DAY_LINES = 3;

export type BrochureCanvasHandle = { element: HTMLDivElement | null; refit: () => void };
type Props = { data: BrochureData; format: BrochureFormat; qrDataUrl: string };

const overflowsY = (el: HTMLElement | null) => !!el && el.scrollHeight > el.clientHeight + 1;
const all = (root: HTMLElement, sel: string) => Array.from(root.querySelectorAll<HTMLElement>(sel));
const showFirst = (items: HTMLElement[], n: number) => items.forEach((li, i) => { li.hidden = i >= n; });

/** Shrinks the hero headline until it fits in two lines without breaking words. */
function fitTitle(root: HTMLElement, title: HTMLElement | null) {
  if (!title) return;
  let s = 1;
  root.style.setProperty("--title", "1");
  const tooBig = () => {
    const lh = parseFloat(getComputedStyle(title).lineHeight) || title.offsetHeight;
    // half a line of slack: glyph overflow and the small top padding are not an extra line
    return title.scrollWidth > title.clientWidth + 1 || title.scrollHeight > lh * (TITLE_LINES + 0.5);
  };
  while (tooBig() && s > TITLE_MIN) { s -= 0.04; root.style.setProperty("--title", s.toFixed(3)); }
}

/** Left column (dates + inclusions): fewer dates first, then compact inclusion icons. */
function fitLeft(root: HTMLElement, left: HTMLElement | null) {
  const deps = all(root, ".bro-deps li[data-dep]"), more = root.querySelector<HTMLElement>(".bro-deps .bro-more");
  showFirst(deps, deps.length); if (more) more.hidden = true;
  root.dataset.inclCompact = "0";
  if (!left) return;
  for (let n = deps.length - 1; overflowsY(left) && n >= MIN_DEPARTURES; n--) {
    showFirst(deps, n);
    if (more) { more.hidden = false; more.textContent = `+ ${deps.length - n} more dates — ask us`; }
  }
  if (overflowsY(left)) root.dataset.inclCompact = "1";
}

/**
 * Right column (highlights + days), never below the type floor:
 * days merged per city → fewer highlights (min 3) → fewer day lines, each with a visible note.
 */
function fitRight(root: HTMLElement, right: HTMLElement | null, totalDays: number) {
  const highs = all(root, ".bro-high li");
  const perDay = root.querySelector<HTMLElement>('.bro-days[data-level="0"]');
  const grouped = root.querySelector<HTMLElement>('.bro-days[data-level="1"]');
  const note = root.querySelector<HTMLElement>(".bro-daynote");
  const setNote = (text: string | null) => { if (note) { note.hidden = !text; note.textContent = text ?? ""; } };
  const useGrouped = (on: boolean) => { if (perDay && grouped) { perDay.hidden = on; grouped.hidden = !on; } };
  showFirst(highs, highs.length);
  useGrouped(false); all(root, ".bro-days li").forEach((li) => { li.hidden = false; });
  setNote(null);
  if (!right) return;
  const over = () => overflowsY(right);
  if (over() && grouped && perDay && grouped.children.length < perDay.children.length) {
    useGrouped(true);
    setNote("Full day-by-day in the itinerary PDF");
  }
  for (let n = highs.length - 1; over() && n >= MIN_HIGHLIGHTS; n--) showFirst(highs, n);
  const items = all(root, ".bro-days:not([hidden]) li");
  for (let n = items.length - 1; over() && n >= MIN_DAY_LINES; n--) {
    showFirst(items, n);
    setNote(`+ Days ${items[n].dataset.from}–${totalDays}: full day-by-day in the itinerary PDF`);
  }
}

/** Fits both columns at the base size; if both fit with room to spare, the type grows. */
const MIN_ZOOM = 0.7;
const ZOOM_STEP = 0.03;

/** Long lines: keep "Day 8–10 · Interlaken" and drop the description rather than cutting it with "…". */
function shortenLongDayLines(root: HTMLElement) {
  for (const li of all(root, '.bro-days[data-level="1"] li')) {
    li.dataset.short = "0";
    const line = li.firstElementChild as HTMLElement | null;
    if (line && line.scrollWidth > line.clientWidth + 1) li.dataset.short = "1";
  }
}

/** Absolute last resort: shrink a column's content as a whole (never clip it). */
function zoomToFit(col: HTMLElement | null) {
  if (!col) return;
  let z = 1;
  col.style.setProperty("--zoom", "1");
  while (overflowsY(col) && z - ZOOM_STEP >= MIN_ZOOM) { z -= ZOOM_STEP; col.style.setProperty("--zoom", z.toFixed(3)); }
}

function fitBody(root: HTMLElement, left: HTMLElement | null, right: HTMLElement | null, totalDays: number) {
  const setFit = (f: number) => root.style.setProperty("--fit", f.toFixed(3));
  setFit(1);
  left?.style.setProperty("--zoom", "1"); right?.style.setProperty("--zoom", "1");
  fitLeft(root, left);
  fitRight(root, right, totalDays);
  shortenLongDayLines(root);
  const trimmed = root.querySelector(".bro-body li[hidden]:not(.bro-more)") || root.dataset.inclCompact === "1"
    || !!root.querySelector('.bro-days[data-level="0"][hidden]');
  if (trimmed) { zoomToFit(left); zoomToFit(right); return; }
  const over = () => overflowsY(left) || overflowsY(right);
  let fit = 1;
  while (fit + FIT_STEP <= MAX_FIT) { setFit(fit + FIT_STEP); if (over()) break; fit += FIT_STEP; }
  setFit(fit);
  shortenLongDayLines(root);
}

/**
 * The brochure, laid out at its exact export size in CSS px (docs/brochure-spec.md). Everything inside is
 * sized in `em`, so the same layout serves 4:5, 9:16 and A4. Long trips are compressed — never cut off.
 */
const BrochureCanvas = forwardRef<BrochureCanvasHandle, Props>(function BrochureCanvas({ data, format, qrDataUrl }, ref) {
  const root = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const left = useRef<HTMLDivElement>(null);
  const right = useRef<HTMLDivElement>(null);
  const size = BROCHURE_FORMATS[format];

  const refit = () => {
    const el = root.current;
    if (!el) return;
    fitTitle(el, title.current);
    fitBody(el, left.current, right.current, data.days);
    el.dataset.fitted = "1";
  };

  useImperativeHandle(ref, () => ({ get element() { return root.current; }, refit }));

  useLayoutEffect(() => {
    refit();
    let alive = true;
    document.fonts?.ready.then(() => { if (alive) refit(); }).catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [format, data]);

  const hero = brochureImageSrc(data.heroUrl, format) ?? "/img/cta-night-1193.webp";
  const hasLeft = data.departures.length > 0 || data.inclusions.length > 0;

  return (
    <div ref={root} className={`bro bro--${format}`} style={{ width: size.width, height: size.height }}
      data-fitted="0">
      {/* 1. Top bar */}
      <div className="bro-top">
        <div className="bro-brand">
          <img src="/brand/mark.png" alt="" crossOrigin="anonymous" />
          <span>Apexora<b>HOLIDAYS</b></span>
        </div>
        <div className="bro-topcontact">
          {data.contact.phone && <p><Phone aria-hidden="true" /><span className="price">{data.contact.phone}</span></p>}
          {data.contact.email && <p><Mail aria-hidden="true" /><span>{data.contact.email}</span></p>}
        </div>
      </div>

      {/* 2. Hero */}
      <header className="bro-hero">
        <img src={hero} alt="" crossOrigin="anonymous" className="bro-hero-img" decoding="sync" />
        <div className="bro-scrim" />
        {data.offerLabel && <p className="bro-offer"><span>{data.offerLabel}</span></p>}
        {data.reference && <p className="bro-ref">Itinerary {data.reference}</p>}
        {data.flightsIncluded && (
          <div className="bro-flight" aria-label="Flights included"><Plane aria-hidden="true" /><span>with<br />Flights</span></div>
        )}
        <div className="bro-titlebox">
          {data.tagline && <p className="bro-tagline">{data.tagline}</p>}
          <h1 ref={title} className="bro-title" aria-label={data.title}>{data.headline}</h1>
          {data.subhead && <p className="bro-subhead">{data.subhead}</p>}
          <p className="bro-nd">{data.nights} Nights <i>|</i> {data.days} Days</p>
        </div>
      </header>

      {/* 3. Price band */}
      <div className="bro-band">
        <div className="bro-price">
          {data.price.amountPaise != null ? (
            <>
              <p className="bro-price-pre">{data.price.prefix}
                {data.price.marketPaise && <s className="price">{formatINR(data.price.marketPaise)}</s>}
                {data.price.marketPaise && data.price.amountPaise != null && (
                  <em className="price">Save {formatINR(data.price.marketPaise - data.price.amountPaise)}</em>)}
              </p>
              <p className="bro-price-amt price">{formatINR(data.price.amountPaise)}<sup>*</sup></p>
              <p className="bro-price-suf">{data.price.suffix}</p>
            </>
          ) : <p className="bro-price-amt">Price on request</p>}
        </div>
        <div className="bro-bandright">
          <p className="bro-band-label">Route</p>
          {data.route && <p className="bro-route">{data.route}</p>}
        </div>
      </div>

      {/* 4–5. Body */}
      <div className={`bro-body ${hasLeft ? "" : "bro-body--wide"}`}>
        {hasLeft && (
          <div ref={left} className="bro-left">
            {data.departures.length > 0 && (
              <section className="bro-deps">
                <p className="bro-deps-h">{data.reference ? "Travel date" : "Departure dates"}</p>
                <ul>{data.departures.map((d, i) => (
                  <li key={i} data-dep=""><Plane aria-hidden="true" /><span className="price">{d.label}</span>{d.fewLeft && <em>Few seats</em>}</li>
                ))}<li className="bro-more" hidden /></ul>
              </section>
            )}
            {data.inclusions.length > 0 && (
              <section className="bro-incl">
                <p className="bro-tag">Inclusions</p>
                <ul>{data.inclusions.map(({ key, label }) => {
                  const Icon = ICONS[key];
                  return <li key={key}><span className="bro-ic"><Icon aria-hidden="true" strokeWidth={1.7} /></span><span>{label}</span></li>;
                })}</ul>
              </section>
            )}
          </div>
        )}
        <div ref={right} className="bro-right">
          {data.highlights.length > 0 && (
            <section className="bro-high">
              <p className="bro-tag">Highlights</p>
              <ul className="bro-list">{data.highlights.map((h, i) => <li key={i}><span>{h}</span></li>)}</ul>
            </section>
          )}
          {data.dayLines.length > 0 && (
            <section>
              <p className="bro-tag">Day-wise itinerary</p>
              <ol className="bro-list bro-days" data-level="0">{data.dayLines.map((d, i) => <DayLine key={i} d={d} />)}</ol>
              <ol className="bro-list bro-days" data-level="1" hidden>{data.dayGroups.map((d, i) => <DayLine key={i} d={d} />)}</ol>
              <p className="bro-daynote" hidden />
            </section>
          )}
        </div>
      </div>

      {/* 6. Departure cities */}
      {data.departureCities.length > 0 && (
        <div className="bro-cities">
          <b>Departure cities</b>
          {data.departureCities.map((c) => <span key={c}><Plane aria-hidden="true" />{c}</span>)}
        </div>
      )}

      {/* 7. Footer */}
      <footer className="bro-foot">
        <div className="bro-foot-main">
          <p><Globe aria-hidden="true" /><span>{data.contact.website}</span></p>
          {(data.contact.phone || data.contact.whatsapp) && <p><Phone aria-hidden="true" /><span className="price">{data.contact.phone || data.contact.whatsapp}</span></p>}
        </div>
        <p className="bro-valid">{data.validity}</p>
        <div className="bro-qr"><img src={qrDataUrl} alt="Scan to chat on WhatsApp" /><span>Scan to<br />WhatsApp</span></div>
      </footer>
    </div>
  );
});

function DayLine({ d }: { d: { label: string; title: string } }) {
  const from = d.label.match(/\d+/)?.[0] ?? "";
  // If the line is too long, the title part is hidden and only "Day 8–10 · Interlaken" stays (no "…").
  return <li data-from={from}><span><b>{d.label}</b>{d.title && <span className="t">: {d.title}</span>}</span></li>;
}

export default BrochureCanvas;
