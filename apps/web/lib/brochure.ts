// One-page brochure (docs/brochure-spec.md, PLAN.md §15 R29): normalises a public package or a quote
// snapshot into one shape, so the same canvas renders both. Pure functions — no React, safe on server and client.
// New package fields (brochure_*, departure_cities, offer_*) are optional: older APIs simply don't send them.
import type { PackageDetail, Settings } from "./types";

export const BROCHURE_FORMATS = {
  post: { label: "Post 4:5", width: 1080, height: 1350 },
  story: { label: "Story 9:16", width: 1080, height: 1920 },
  // A4 portrait at 96 CSS px per inch (210 × 296.5 mm — a hair under 297 so print never spills to page 2).
  // Exported images use scale 2.5 → 1985 × 2800 px (~240 dpi).
  a4: { label: "A4 PDF", width: 794, height: 1120 },
} as const;
export type BrochureFormat = keyof typeof BROCHURE_FORMATS;

export function parseFormat(v: string | string[] | undefined): BrochureFormat {
  const s = Array.isArray(v) ? v[0] : v;
  return s === "story" || s === "a4" ? s : "post";
}

export const INCLUSION_KEYS = ["flights", "hotels", "transfers", "sightseeing", "meals", "visa", "insurance", "tour_manager"] as const;
export type InclusionKey = (typeof INCLUSION_KEYS)[number];
export type BrochureInclusion = { key: InclusionKey; label: string };
export type BrochureDay = { label: string; title: string };
export type BrochureDeparture = { label: string; fewLeft: boolean };

export type BrochureData = {
  title: string;
  /** Short hero headline ("Grand Europe") and the rest of the title as a subtitle. */
  headline: string;
  subhead?: string | null;
  tagline?: string | null;
  nights: number;
  days: number;
  heroUrl?: string | null;
  route: string;
  dayLines: BrochureDay[];
  /** Same days merged per city ("Day 4–6 · Paris") — used when the per-day list doesn't fit. */
  dayGroups: BrochureDay[];
  highlights: string[];
  inclusions: BrochureInclusion[];
  departures: BrochureDeparture[];
  departureCities: string[];
  flightsIncluded: boolean;
  offerLabel?: string | null;
  price: { amountPaise: number | null; marketPaise: number | null; prefix: string; suffix: string };
  validity: string;
  reference?: string | null;
  contact: { phone?: string; whatsapp?: string; email?: string; website: string };
  whatsappUrl: string;
  shareUrl: string;
  fileBase: string;
};

/** Fields the backend adds for R26/R29. All optional so the web keeps working against an older API. */
export type BrochureExtras = {
  brochure_mode?: "generated" | "uploaded" | null;
  brochure_url?: string | null;
  brochure_image?: string | null;
  brochure_tagline?: string | null;
  departure_cities?: string[] | null;
  brochure_inclusions?: string[] | null;
  offer_label?: string | null;
  offer_starts_at?: string | null;
  offer_ends_at?: string | null;
};

export const MAX_HIGHLIGHTS = 6;

/** "Grand Europe — London, Paris…" → headline "Grand Europe", subhead "London, Paris…". */
export function splitTitle(title: string): { headline: string; subhead: string | null } {
  const t = (title ?? "").trim();
  const m = t.match(/^(.+?)\s+[—–-]\s+(.+)$/) ?? t.match(/^(.+?):\s+(.+)$/);
  if (m && m[1].trim().length >= 3) return { headline: m[1].trim(), subhead: m[2].trim() };
  return { headline: t, subhead: null };
}

type DayIn = { day_number: number; title: string; stop_order?: number | null };

/** Consecutive days in the same city become one line: "Day 4–6 · Paris" + their titles. */
export function dayGroups(days: DayIn[], cityOf: (order?: number | null) => string | undefined): BrochureDay[] {
  const sorted = [...days].sort((a, b) => a.day_number - b.day_number);
  const out: { from: number; to: number; stop: number | null | undefined; titles: string[] }[] = [];
  for (const d of sorted) {
    const last = out[out.length - 1];
    if (last && d.stop_order != null && last.stop === d.stop_order && d.day_number === last.to + 1) {
      out[out.length - 1] = { ...last, to: d.day_number, titles: [...last.titles, (d.title ?? "").trim()] };
    } else out.push({ from: d.day_number, to: d.day_number, stop: d.stop_order, titles: [(d.title ?? "").trim()] });
  }
  return out.map((g) => {
    const city = cityOf(g.stop);
    const range = g.from === g.to ? `Day ${g.from}` : `Day ${g.from}–${g.to}`;
    return { label: city && g.from !== g.to ? `${range} · ${city}` : range, title: g.titles.join(" · ") };
  });
}
export const MAX_DEPARTURES = 12;

/** The uploaded brochure image, if the package is set to use one. */
export function uploadedBrochure(pkg: BrochureExtras): string | null {
  if (pkg.brochure_mode !== "uploaded") return null;
  return (pkg.brochure_image || pkg.brochure_url || "").trim() || null;
}

export function waLink(number: string | undefined, text: string): string {
  const n = (number ?? "").replace(/\D/g, "");
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(text)}` : `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/** "Pattaya 3N · Bangkok 1N" — consecutive stays in the same city are merged. */
export function routeString(stops: { city: string; nights: number }[]): string {
  const merged: { city: string; nights: number }[] = [];
  for (const s of stops) {
    if (!s.city) continue;
    const last = merged[merged.length - 1];
    if (last && last.city === s.city) merged[merged.length - 1] = { ...last, nights: last.nights + s.nights };
    else merged.push({ city: s.city, nights: s.nights });
  }
  return merged.map((s) => `${s.city}${s.nights ? ` ${s.nights}N` : ""}`).join(" · ");
}

/** Day titles as one-liners; runs of identical titles merge into "Day 6–8". */
export function dayLines(days: { day_number: number; title: string }[]): BrochureDay[] {
  const sorted = [...days].sort((a, b) => a.day_number - b.day_number);
  const out: { from: number; to: number; title: string }[] = [];
  for (const d of sorted) {
    const title = (d.title ?? "").trim();
    const last = out[out.length - 1];
    if (last && last.title.toLowerCase() === title.toLowerCase() && d.day_number === last.to + 1) out[out.length - 1] = { ...last, to: d.day_number };
    else out.push({ from: d.day_number, to: d.day_number, title });
  }
  return out.map((r) => ({ label: r.from === r.to ? `Day ${r.from}` : `Day ${r.from}–${r.to}`, title: r.title }));
}

const DAY_MS = 86_400_000;
function fmtDay(d: Date, withYear: boolean): string {
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" });
}

/** Upcoming, bookable departures as "19 May – 23 May 2027". */
export function departureLines(
  deps: { start_date: string; end_date?: string | null; status?: string }[], nights: number, today = new Date(), max = MAX_DEPARTURES,
): BrochureDeparture[] {
  const t0 = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return deps
    .map((d) => ({ d, start: new Date(`${d.start_date.slice(0, 10)}T00:00:00Z`) }))
    .filter(({ d, start }) => !Number.isNaN(start.getTime()) && start.getTime() >= t0 && d.status !== "sold_out")
    .sort((a, b) => a.start.getTime() - b.start.getTime())
    .slice(0, max)
    .map(({ d, start }) => {
      const end = d.end_date ? new Date(`${d.end_date.slice(0, 10)}T00:00:00Z`) : new Date(start.getTime() + nights * DAY_MS);
      return { label: `${fmtDay(start, false)} – ${fmtDay(end, true)}`, fewLeft: d.status === "few_left" };
    });
}

type InclusionSource = {
  explicit?: string[] | null;
  flightsIncluded: boolean;
  hotelClasses: number[];
  hasHotels: boolean;
  mealsSummary?: string | null;
  mealDays: number;
  vehicle?: string | null;
  tourManager?: string | null;
  inclusionTexts: string[];
  exclusionTexts: string[];
};

const RX: Record<Exclude<InclusionKey, "hotels">, RegExp> = {
  flights: /\b(flights?|air ?fare|airfare|air tickets?)\b/i,
  transfers: /\b(transfers?|pick[- ]?ups?|drops?|coach|cab|vehicle|chauffeur|sedan|suv|tempo traveller|innova)\b/i,
  sightseeing: /\b(sightseeing|sight-seeing|excursions?|guided|city tour|tours?|entry tickets?|entrances?|cruise|safari|darshan)\b/i,
  meals: /\b(breakfasts?|lunch(es)?|dinners?|meals?|half board|full board|all inclusive)\b/i,
  visa: /\bvisa\b/i,
  insurance: /\binsurance\b/i,
  tour_manager: /\b(tour manager|tour leader|tour escort)\b/i,
};

const mentions = (texts: string[], rx: RegExp) => texts.some((t) => rx.test(t));

function inclusionLabel(key: InclusionKey, src: InclusionSource): string {
  switch (key) {
    case "hotels": {
      const cls = [...new Set(src.hotelClasses)].sort((a, b) => a - b);
      return cls.length ? `${cls.map((c) => `${c}★`).join("/")} Hotels` : "Hotels";
    }
    case "flights": return "Flights";
    case "transfers": return "Transfers";
    case "sightseeing": return "Sightseeing";
    case "meals": return src.mealsSummary && src.mealsSummary.length <= 18 ? src.mealsSummary : "Meals";
    case "visa": return "Visa";
    case "insurance": return "Insurance";
    case "tour_manager": return "Tour Manager";
  }
}

/** `brochure_inclusions` when the ERP sets it; otherwise inferred from the package (exclusions win). */
export function detectInclusions(src: InclusionSource): BrochureInclusion[] {
  const valid = (k: string): k is InclusionKey => (INCLUSION_KEYS as readonly string[]).includes(k);
  let keys: InclusionKey[];
  if (src.explicit && src.explicit.length) {
    keys = INCLUSION_KEYS.filter((k) => src.explicit!.filter(valid).includes(k));
  } else {
    const inc = src.inclusionTexts, exc = src.exclusionTexts;
    const has = (k: Exclude<InclusionKey, "hotels">) => mentions(inc, RX[k]) && !mentions(exc, RX[k]);
    keys = INCLUSION_KEYS.filter((k) => {
      switch (k) {
        case "flights": return src.flightsIncluded || has("flights");
        case "hotels": return src.hasHotels;
        case "transfers": return !!src.vehicle || has("transfers");
        case "sightseeing": return has("sightseeing");
        case "meals": return src.mealDays > 0 || !!src.mealsSummary || has("meals");
        case "tour_manager": return !!src.tourManager || has("tour_manager");
        default: return has(k);
      }
    });
  }
  return keys.map((key) => ({ key, label: inclusionLabel(key, src) }));
}

export function isOfferActive(p: BrochureExtras, now = new Date()): boolean {
  if (!p.offer_label) return false;
  const t = now.getTime();
  const from = p.offer_starts_at ? Date.parse(p.offer_starts_at) : NaN;
  const to = p.offer_ends_at ? Date.parse(p.offer_ends_at) : NaN;
  return (Number.isNaN(from) || from <= t) && (Number.isNaN(to) || t <= to);
}

const fileSafe = (s: string) => s.replace(/[^a-z0-9-]+/gi, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
const cleanList = (xs?: (string | null | undefined)[] | null) => (xs ?? []).map((x) => (x ?? "").trim()).filter(Boolean);

export function fromPackage(pkg: PackageDetail & BrochureExtras, settings: Settings | undefined, origin: string, now = new Date()): BrochureData {
  const low = [...pkg.prices].sort((a, b) => a.selling_price_paise - b.selling_price_paise)[0];
  const contact = settings?.contact;
  const shareUrl = `${origin}/brochure/${pkg.slug}`;
  const stops = pkg.stops.filter((s) => !s.optional);
  return {
    title: pkg.title,
    ...headlineOf(pkg.title),
    tagline: pkg.brochure_tagline?.trim() || null,
    nights: pkg.nights,
    days: pkg.days,
    heroUrl: pkg.hero_url || pkg.card_url,
    route: routeString(stops) || pkg.route,
    dayLines: dayLines(pkg.itinerary),
    dayGroups: dayGroups(pkg.itinerary, (o) => pkg.stops.find((x) => x.order === o)?.city),
    highlights: cleanList(pkg.highlights).slice(0, MAX_HIGHLIGHTS),
    inclusions: detectInclusions({
      explicit: pkg.brochure_inclusions,
      flightsIncluded: pkg.flights_included,
      hotelClasses: pkg.prices.map((p) => p.hotel_class),
      hasHotels: pkg.hotels.length > 0 || pkg.prices.length > 0,
      mealsSummary: pkg.meals_summary,
      mealDays: pkg.itinerary.filter((d) => d.meal_b || d.meal_l || d.meal_d).length,
      vehicle: pkg.vehicle,
      tourManager: pkg.tour_manager,
      inclusionTexts: pkg.inclusions.map((i) => i.text),
      exclusionTexts: pkg.exclusions.map((e) => e.text),
    }),
    departures: departureLines(pkg.departures ?? [], pkg.nights, now),
    departureCities: cleanList(pkg.departure_cities),
    flightsIncluded: pkg.flights_included,
    offerLabel: isOfferActive(pkg, now) ? pkg.offer_label : null,
    price: {
      amountPaise: low?.selling_price_paise ?? pkg.starting_price_paise ?? null,
      marketPaise: low && low.market_price_paise > low.selling_price_paise ? low.market_price_paise : null,
      prefix: "Starting from", suffix: "per person",
    },
    validity: "*Per person on twin sharing. Prices subject to availability. T&C apply.",
    contact: { phone: contact?.phone, whatsapp: contact?.whatsapp, email: contact?.email, website: hostOf(origin) },
    whatsappUrl: waLink(contact?.whatsapp, `Hi Apexora! I'm interested in ${pkg.title} (${pkg.nights}N/${pkg.days}D). ${shareUrl}`),
    shareUrl,
    fileBase: `Apexora-${fileSafe(pkg.slug)}-brochure`,
  };
}

// Quote snapshot shape: see services/api/app/services/crm.py build_snapshot + /public/quotes/{token}.
type QuoteLike = {
  number: string; valid_until?: string | null; lead_code?: string;
  snapshot: {
    package: BrochureExtras & { title: string; slug: string; nights: number; days: number; hero_url?: string | null;
      flights_included: boolean; highlights?: string[]; meals_summary?: string | null; vehicle?: string | null; tour_manager?: string | null };
    hotel_class: number; travel_date?: string | null;
    stops: { order?: number; city: string; nights: number; optional?: boolean }[];
    days: { day_number: number; stop_order?: number | null; title: string; meal_b: boolean; meal_l: boolean; meal_d: boolean }[];
    inclusions: { text: string }[]; exclusions: string[];
    options?: { label: string; selected?: boolean; default_selected?: boolean }[];
  };
  price_breakdown: { total_paise: number; market_total_paise: number;
    travellers: { adults: number; children_with_bed: number; children_without_bed: number; infants: number } };
  contact?: { phone?: string; whatsapp?: string; email?: string };
  whatsapp_url?: string;
};

export function fromQuote(q: QuoteLike, token: string, origin: string): BrochureData {
  const s = q.snapshot, pk = s.package, b = q.price_breakdown, t = b.travellers;
  const kids = t.children_with_bed + t.children_without_bed + t.infants;
  const who = `${t.adults} adult${t.adults === 1 ? "" : "s"}${kids ? ` + ${kids} child${kids === 1 ? "" : "ren"}` : ""}`;
  const added = (s.options ?? []).filter((o) => o.selected && !o.default_selected).map((o) => o.label);
  const shareUrl = `${origin}/brochure/quote/${token}`;
  const travel = s.travel_date ? departureLines([{ start_date: s.travel_date }], pk.nights, new Date(0), 1) : [];
  return {
    title: pk.title,
    ...headlineOf(pk.title),
    tagline: pk.brochure_tagline?.trim() || null,
    nights: pk.nights,
    days: pk.days,
    heroUrl: pk.hero_url,
    route: routeString(s.stops),
    dayLines: dayLines(s.days),
    dayGroups: dayGroups(s.days, (o) => s.stops.find((x) => x.order === o)?.city),
    highlights: cleanList([...(pk.highlights ?? []), ...added]).slice(0, MAX_HIGHLIGHTS),
    inclusions: detectInclusions({
      explicit: pk.brochure_inclusions,
      flightsIncluded: pk.flights_included,
      hotelClasses: [s.hotel_class],
      hasHotels: true,
      mealsSummary: pk.meals_summary,
      mealDays: s.days.filter((d) => d.meal_b || d.meal_l || d.meal_d).length,
      vehicle: pk.vehicle,
      tourManager: pk.tour_manager,
      inclusionTexts: s.inclusions.map((i) => i.text),
      exclusionTexts: s.exclusions,
    }),
    departures: travel,
    departureCities: cleanList(pk.departure_cities),
    flightsIncluded: pk.flights_included,
    offerLabel: null,
    price: { amountPaise: b.total_paise, marketPaise: b.market_total_paise > b.total_paise ? b.market_total_paise : null,
      prefix: "Your price", suffix: `total · ${who}` },
    validity: q.valid_until ? `*Valid till ${formatDate(q.valid_until)}, subject to availability. T&C apply.` : "*Subject to availability. T&C apply.",
    reference: q.number,
    contact: { phone: q.contact?.phone, whatsapp: q.contact?.whatsapp, email: q.contact?.email, website: hostOf(origin) },
    whatsappUrl: q.whatsapp_url || waLink(q.contact?.whatsapp, `Hi Apexora! About my itinerary ${q.number}.`),
    shareUrl,
    fileBase: `Apexora-${fileSafe(pk.slug)}-${fileSafe(q.number)}-brochure`,
  };
}

function headlineOf(title: string) {
  const { headline, subhead } = splitTitle(title);
  return { headline, subhead };
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function hostOf(origin: string): string {
  try { return new URL(origin).host.replace(/^www\./, ""); } catch { return origin; }
}
