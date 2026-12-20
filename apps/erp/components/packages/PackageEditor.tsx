"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Copy, ExternalLink, MapPin, Save } from "lucide-react";
import { formatINR, paiseToRupees, rupeesToPaise } from "@apexora/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { WEB_URL } from "@/lib/utils";
import ListEditor from "./ListEditor";
import ImageField from "@/components/ImageField";
import { Badge, Button, Card, Checkbox, Field, Input, PageHeader, Select, Tabs, Textarea } from "@/components/ui";

type Pkg = Record<string, any>;
const BLANK: Pkg = {
  destination_id: 0, title: "", slug: "", subtitle: "", journey_intro: "", nights: 5, days: 6, trip_type: "group", themes: [], max_group_size: null,
  vehicle: "", flights_included: false, flights_note: "", tour_manager: "", tips_note: "", meals_summary: "", diet_options: ["veg", "nonveg", "jain"],
  visa_note: "", joining_note: "", highlights: [], food_highlights: [], what_to_expect: [], accent: "navy", policy_set_id: null, is_featured: false,
  sort_order: 0, hero_url: "", card_url: "", gallery: [], seo_title: "", seo_description: "",
  stops: [], itinerary: [], hotels: [], inclusions: [], exclusions: [], options: [], prices: [], departures: [],
};
const TABS = [
  { key: "basics", label: "Basics" }, { key: "route", label: "Route & stops" }, { key: "days", label: "Day by day" }, { key: "hotels", label: "Hotels" },
  { key: "incl", label: "Inclusions" }, { key: "options", label: "Options & add-ons" }, { key: "pricing", label: "Pricing" },
  { key: "departures", label: "Departures" }, { key: "more", label: "Policies & SEO" },
];
const lines = (v: string) => v.split("\n").map((s) => s.trim()).filter(Boolean);
const Rs = ({ value, onChange, placeholder }: { value?: number | null; onChange: (p: number | null) => void; placeholder?: string }) => (
  <Input type="number" min={0} step="1" placeholder={placeholder ?? "₹"} value={value == null ? "" : paiseToRupees(value)}
    onChange={(e) => onChange(e.target.value === "" ? null : rupeesToPaise(Number(e.target.value)))} />
);

export default function PackageEditor({ id }: { id: number | null }) {
  const router = useRouter();
  const qc = useQueryClient();
  const { ability } = useAuth();
  const [tab, setTab] = useState("basics");
  const [p, setP] = useState<Pkg>(BLANK);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const loaded = useQuery({ queryKey: ["package", id], queryFn: () => api(`/v1/packages/${id}`), enabled: !!id });
  const dests = useQuery({ queryKey: ["dest-options"], queryFn: () => api("/v1/destinations?page_size=200") });
  const sets = useQuery({ queryKey: ["policy-sets"], queryFn: () => api("/v1/policy-sets") });
  const acts = useQuery({ queryKey: ["activity-options"], queryFn: () => api("/v1/activities?page_size=500") });
  useEffect(() => { if (loaded.data) { setP(loaded.data); setDirty(false); } }, [loaded.data]);
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); } };
    window.addEventListener("beforeunload", h); return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);
  const set = (patch: Pkg) => { setP((x) => ({ ...x, ...patch })); setDirty(true); };
  const canEdit = id ? ability.can("update", "packages") : ability.can("create", "packages");
  const nightsTotal = useMemo(() => p.stops.reduce((a: number, s: any) => a + (Number(s.nights) || 0), 0), [p.stops]);
  const classes: number[] = p.prices.map((x: any) => x.hotel_class);

  async function save() {
    if (!p.destination_id) { setTab("basics"); return toast.error("Choose a destination"); }
    setBusy(true);
    const body: Pkg = { ...p };
    ["id", "uuid", "status", "destination_name", "destination_slug", "is_international", "route", "policies", "created_at", "updated_at", "created_by", "updated_by"].forEach((k) => delete body[k]);
    body.stops = p.stops.map((s: any, i: number) => ({ ...s, order: i + 1 }));
    try {
      const r = id ? await api(`/v1/packages/${id}`, { method: "PUT", json: body }) : await api("/v1/packages", { method: "POST", json: body });
      toast.success("Package saved"); setDirty(false); qc.invalidateQueries({ queryKey: ["packages"] });
      if (!id) router.replace(`/packages/${r.id}`); else { setP(r); qc.setQueryData(["package", id], r); }
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }
  async function setStatus(status: string) {
    if (dirty) return toast.error("Save your changes first");
    try { const r = await api(`/v1/packages/${id}/status?status=${status}`, { method: "POST" }); setP(r); qc.invalidateQueries({ queryKey: ["packages"] });
      toast.success(status === "published" ? "Published — the website updates within a minute" : `Moved to ${status}`); }
    catch (e) { toast.error((e as Error).message); }
  }
  async function duplicate() {
    try { const r = await api(`/v1/packages/${id}/duplicate`, { method: "POST" }); toast.success("Copy created as draft"); router.push(`/packages/${r.id}`); }
    catch (e) { toast.error((e as Error).message); }
  }
  async function geocode(i: number) {
    const s = p.stops[i];
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(`${s.city}${s.country ? `, ${s.country}` : ""}`)}`).then((x) => x.json());
      if (!r[0]) return toast.error("Place not found — type coordinates manually");
      set({ stops: p.stops.map((x: any, j: number) => (j === i ? { ...x, lat: Number(Number(r[0].lat).toFixed(4)), lng: Number(Number(r[0].lon).toFixed(4)) } : x)) });
    } catch { toast.error("Lookup failed — type coordinates manually"); }
  }

  if (id && loaded.isLoading) return <p className="text-muted">Loading…</p>;
  return (
    <>
      <PageHeader title={p.title || "New package"} subtitle={p.route || (id ? "" : "Fill in the basics, then add stops, days and prices.")}
        actions={<>
          {p.status && <Badge tone={p.status} className="self-center">{p.status}</Badge>}
          {id && p.status === "published" && <a href={`${WEB_URL}/packages/${p.slug}`} target="_blank" rel="noreferrer"><Button variant="outline"><ExternalLink className="h-4 w-4" />View on site</Button></a>}
          {id && ability.can("create", "packages") && <Button variant="outline" onClick={duplicate}><Copy className="h-4 w-4" />Duplicate</Button>}
          {id && ability.can("publish", "packages") && (p.status === "published"
            ? <Button variant="outline" onClick={() => setStatus("draft")}>Unpublish</Button>
            : <Button variant="gold" onClick={() => setStatus("published")}>Publish</Button>)}
          {canEdit && <Button onClick={save} loading={busy}><Save className="h-4 w-4" />{dirty ? "Save changes" : "Saved"}</Button>}
        </>} />
      <Tabs tabs={TABS} value={tab} onChange={setTab} />
      <fieldset disabled={!canEdit} className="mt-4">
        {tab === "basics" && (
          <Card>
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Title"><Input value={p.title} onChange={(e) => set({ title: e.target.value })} /></Field>
              <Field label="Destination"><Select value={p.destination_id || ""} onChange={(e) => set({ destination_id: Number(e.target.value) })}>
                <option value="">Choose</option>{dests.data?.items.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></Field>
              <Field label="Subtitle" className="md:col-span-2"><Input value={p.subtitle ?? ""} onChange={(e) => set({ subtitle: e.target.value })} /></Field>
              <Field label="The journey (intro paragraph)" className="md:col-span-2"><Textarea rows={4} value={p.journey_intro ?? ""} onChange={(e) => set({ journey_intro: e.target.value })} /></Field>
              <div className="grid grid-cols-3 gap-3">
                <Field label="Nights" hint={nightsTotal !== p.nights ? `(stops add up to ${nightsTotal})` : ""}><Input type="number" value={p.nights} onChange={(e) => set({ nights: Number(e.target.value) })} /></Field>
                <Field label="Days"><Input type="number" value={p.days} onChange={(e) => set({ days: Number(e.target.value) })} /></Field>
                <Field label="Max group"><Input type="number" value={p.max_group_size ?? ""} onChange={(e) => set({ max_group_size: e.target.value ? Number(e.target.value) : null })} /></Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Trip type"><Select value={p.trip_type} onChange={(e) => set({ trip_type: e.target.value })}><option value="group">Group departure</option><option value="private">Private</option><option value="fit">Customised (FIT)</option></Select></Field>
                <Field label="Card colour"><Select value={p.accent} onChange={(e) => set({ accent: e.target.value })}><option value="navy">Midnight blue</option><option value="gold">Champagne gold</option></Select></Field>
              </div>
              <Field label="Themes" hint="comma separated"><Input value={p.themes.join(", ")} placeholder="family, honeymoon, pilgrimage" onChange={(e) => set({ themes: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })} /></Field>
              <Field label="Vehicle"><Input value={p.vehicle ?? ""} onChange={(e) => set({ vehicle: e.target.value })} /></Field>
              <Field label="Tour manager"><Input value={p.tour_manager ?? ""} onChange={(e) => set({ tour_manager: e.target.value })} /></Field>
              <Field label="Tips"><Input value={p.tips_note ?? ""} onChange={(e) => set({ tips_note: e.target.value })} /></Field>
              <Field label="Meals summary"><Input value={p.meals_summary ?? ""} placeholder="9 breakfasts, 8 lunches, 9 dinners" onChange={(e) => set({ meals_summary: e.target.value })} /></Field>
              <div><span className="mb-1 block text-[12px] font-bold text-muted">Food options</span><div className="flex gap-4 pt-2">
                {[["veg", "Veg"], ["nonveg", "Non-veg"], ["jain", "Jain"]].map(([k, l]) => <Checkbox key={k} label={l} checked={p.diet_options.includes(k)}
                  onChange={(v) => set({ diet_options: v ? [...p.diet_options, k] : p.diet_options.filter((x: string) => x !== k) })} />)}</div></div>
              <div className="flex items-end gap-4"><Checkbox label="Flights included" checked={p.flights_included} onChange={(v) => set({ flights_included: v })} />
                <Checkbox label="Featured on homepage" checked={p.is_featured} onChange={(v) => set({ is_featured: v })} /></div>
              <Field label="Flights note"><Input value={p.flights_note ?? ""} placeholder="Into London, out of Rome" onChange={(e) => set({ flights_note: e.target.value })} /></Field>
              <Field label="Visa note"><Input value={p.visa_note ?? ""} onChange={(e) => set({ visa_note: e.target.value })} /></Field>
              <Field label="Joining direct note"><Input value={p.joining_note ?? ""} onChange={(e) => set({ joining_note: e.target.value })} /></Field>
              <ImageField label="Hero image" value={p.hero_url} onChange={(v) => set({ hero_url: v })} />
              <ImageField label="Card image" value={p.card_url} onChange={(v) => set({ card_url: v })} />
              <Field label="Highlights" hint="one per line"><Textarea rows={6} value={p.highlights.join("\n")} onChange={(e) => set({ highlights: lines(e.target.value) })} /></Field>
              <Field label="Food highlights" hint="one per line"><Textarea rows={6} value={p.food_highlights.join("\n")} onChange={(e) => set({ food_highlights: lines(e.target.value) })} /></Field>
              <Field label="What to expect (this package)" hint="one per line" className="md:col-span-2"><Textarea rows={3} value={p.what_to_expect.join("\n")} onChange={(e) => set({ what_to_expect: lines(e.target.value) })} /></Field>
            </div>
          </Card>
        )}

        {tab === "route" && (
          <Card title="Route & stops" action={<span className="text-[12px] text-muted">Stops appear numbered on the map in this order · total {nightsTotal} nights</span>}>
            <ListEditor items={p.stops} onChange={(v) => set({ stops: v })} addLabel="Add stop" empty="No stops yet — add each city where travellers stay."
              blank={(): any => ({ order: p.stops.length + 1, city: "", country: "", lat: 0, lng: 0, nights: 1, image_url: "" })}
              render={(s: any, up, i) => (
                <div className="grid gap-2 md:grid-cols-[28px_1.2fr_1fr_90px_100px_100px_auto] md:items-end">
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-gold text-[12px] font-bold text-night">{i + 1}</span>
                  <Field label="City"><Input value={s.city} onChange={(e) => up({ city: e.target.value })} /></Field>
                  <Field label="Country"><Input value={s.country ?? ""} onChange={(e) => up({ country: e.target.value })} /></Field>
                  <Field label="Nights"><Input type="number" min={0} value={s.nights} onChange={(e) => up({ nights: Number(e.target.value) })} /></Field>
                  <Field label="Latitude"><Input type="number" step="0.0001" value={s.lat} onChange={(e) => up({ lat: Number(e.target.value) })} /></Field>
                  <Field label="Longitude"><Input type="number" step="0.0001" value={s.lng} onChange={(e) => up({ lng: Number(e.target.value) })} /></Field>
                  <Button type="button" variant="outline" onClick={() => geocode(i)} title="Find coordinates"><MapPin className="h-4 w-4" />Find</Button>
                  <div className="md:col-span-7"><ImageField value={s.image_url} onChange={(v) => up({ image_url: v })} /></div>
                </div>
              )} />
          </Card>
        )}

        {tab === "days" && (
          <Card title="Day by day">
            <ListEditor items={p.itinerary} onChange={(v) => set({ itinerary: v.map((d: any, i: number) => ({ ...d, day_number: i + 1 })) })} addLabel="Add day"
              blank={(): any => ({ day_number: p.itinerary.length + 1, stop_order: p.stops.length ? 1 : null, title: "", description: "", meal_b: true, meal_l: false, meal_d: true, meal_note: "", image_url: "" })}
              render={(d: any, up, i) => (
                <div className="grid gap-2 md:grid-cols-[70px_1fr_200px]">
                  <p className="font-serif text-[26px] text-gold">{String(i + 1).padStart(2, "0")}</p>
                  <Field label="Title"><Input value={d.title} onChange={(e) => up({ title: e.target.value })} /></Field>
                  <Field label="Overnight / city"><Select value={d.stop_order ?? ""} onChange={(e) => up({ stop_order: e.target.value ? Number(e.target.value) : null })}>
                    <option value="">—</option>{p.stops.map((s: any, j: number) => <option key={j} value={j + 1}>{j + 1}. {s.city}</option>)}</Select></Field>
                  <Field label="Description" className="md:col-span-3"><Textarea rows={3} value={d.description ?? ""} onChange={(e) => up({ description: e.target.value })} /></Field>
                  <div className="flex flex-wrap items-center gap-4 md:col-span-3">
                    <Checkbox label="Breakfast" checked={d.meal_b} onChange={(v) => up({ meal_b: v })} />
                    <Checkbox label="Lunch" checked={d.meal_l} onChange={(v) => up({ meal_l: v })} />
                    <Checkbox label="Dinner" checked={d.meal_d} onChange={(v) => up({ meal_d: v })} />
                    <Input className="max-w-[260px]" placeholder="Meal note (e.g. Packed lunch)" value={d.meal_note ?? ""} onChange={(e) => up({ meal_note: e.target.value })} />
                  </div>
                </div>
              )} />
          </Card>
        )}

        {tab === "hotels" && (
          <Card title="Hotels by class" action={<span className="text-[12px] text-muted">Add prices for a class in the Pricing tab to offer it</span>}>
            {!classes.length && <p className="text-muted">Add at least one price row (3★/4★/5★) first.</p>}
            <div className="space-y-6">{classes.map((cls) => (
              <div key={cls}><p className="mb-2 font-serif text-[20px] text-navy">{cls}★ hotels</p>
                <div className="grid gap-2">{p.stops.map((s: any, i: number) => {
                  const order = i + 1; const h = p.hotels.find((x: any) => x.hotel_class === cls && x.stop_order === order) ?? { stop_order: order, hotel_class: cls, name: "", room_type: "", board: "", or_similar: true };
                  const up = (patch: any) => set({ hotels: [...p.hotels.filter((x: any) => !(x.hotel_class === cls && x.stop_order === order)), { ...h, ...patch }].filter((x: any) => x.name) });
                  return (
                    <div key={order} className="grid gap-2 rounded-[10px] border border-line p-2 md:grid-cols-[140px_1.5fr_1fr_1fr_auto] md:items-center">
                      <p className="text-[13px] font-bold">{order}. {s.city} · {s.nights}N</p>
                      <Input placeholder="Hotel name" value={h.name} onChange={(e) => up({ name: e.target.value })} />
                      <Input placeholder="Room type" value={h.room_type ?? ""} onChange={(e) => up({ room_type: e.target.value })} />
                      <Input placeholder="Board (Breakfast)" value={h.board ?? ""} onChange={(e) => up({ board: e.target.value })} />
                      <Checkbox label="or similar" checked={h.or_similar} onChange={(v) => up({ or_similar: v })} />
                    </div>
                  );
                })}</div></div>
            ))}</div>
          </Card>
        )}

        {tab === "incl" && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="What's included">
              <ListEditor items={p.inclusions} onChange={(v) => set({ inclusions: v.map((x: any, i: number) => ({ ...x, sort_order: i })) })} addLabel="Add inclusion"
                blank={(): any => ({ stop_order: null, text: "", sort_order: p.inclusions.length })}
                render={(it: any, up) => (
                  <div className="grid gap-2 sm:grid-cols-[150px_1fr]">
                    <Select value={it.stop_order ?? ""} onChange={(e) => up({ stop_order: e.target.value ? Number(e.target.value) : null })}>
                      <option value="">Whole trip</option>{p.stops.map((s: any, j: number) => <option key={j} value={j + 1}>{s.city}</option>)}</Select>
                    <Input value={it.text} onChange={(e) => up({ text: e.target.value })} />
                  </div>)} />
            </Card>
            <Card title="Not included">
              <ListEditor items={p.exclusions} onChange={(v) => set({ exclusions: v.map((x: any, i: number) => ({ ...x, sort_order: i })) })} addLabel="Add exclusion"
                blank={(): any => ({ text: "", sort_order: p.exclusions.length })} render={(it: any, up) => <Input value={it.text} onChange={(e) => up({ text: e.target.value })} />} />
            </Card>
          </div>
        )}

        {tab === "options" && (
          <Card title="Options & add-ons" action={<span className="max-w-md text-right text-[12px] text-muted">Default options are already in the base price. Options sharing a group are either/or (e.g. Louvre ↔ Disneyland).</span>}>
            <ListEditor items={p.options} onChange={(v) => set({ options: v.map((x: any, i: number) => ({ ...x, sort_order: i })) })} addLabel="Add option"
              blank={(): any => ({ key: `option-${p.options.length + 1}`, label: "", category: "sightseeing", day_number: null, price_adult_paise: 0, price_child_paise: null, default_selected: false, group_key: null, description: "" })}
              render={(o: any, up) => (
                <div className="grid gap-2 md:grid-cols-4">
                  <Field label="Label" className="md:col-span-2"><Input value={o.label} onChange={(e) => up({ label: e.target.value })} /></Field>
                  <Field label="From library"><Select value={o.activity_id ?? ""} onChange={(e) => {
                    const a = acts.data?.items.find((x: any) => x.id === Number(e.target.value));
                    up(a ? { activity_id: a.id, label: o.label || a.name, category: a.category, price_adult_paise: o.price_adult_paise || a.default_price_paise } : { activity_id: null });
                  }}><option value="">—</option>{acts.data?.items.map((a: any) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
                  <Field label="Key" hint="(stable id)"><Input value={o.key} onChange={(e) => up({ key: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") })} /></Field>
                  <Field label="Category"><Select value={o.category} onChange={(e) => up({ category: e.target.value })}>{["sightseeing", "adventure", "food", "culture", "pilgrimage", "shopping", "transfer", "upgrade"].map((c) => <option key={c}>{c}</option>)}</Select></Field>
                  <Field label="Day"><Select value={o.day_number ?? ""} onChange={(e) => up({ day_number: e.target.value ? Number(e.target.value) : null })}><option value="">—</option>{p.itinerary.map((d: any) => <option key={d.day_number} value={d.day_number}>Day {d.day_number}</option>)}</Select></Field>
                  <Field label="Adult price ₹"><Rs value={o.price_adult_paise} onChange={(v) => up({ price_adult_paise: v ?? 0 })} /></Field>
                  <Field label="Child price ₹" hint="blank = adult"><Rs value={o.price_child_paise} onChange={(v) => up({ price_child_paise: v })} /></Field>
                  <Field label="Either/or group" hint="optional"><Input value={o.group_key ?? ""} placeholder="paris-day6" onChange={(e) => up({ group_key: e.target.value || null })} /></Field>
                  <div className="flex items-end pb-2"><Checkbox label="Included by default" checked={o.default_selected} onChange={(v) => up({ default_selected: v })} /></div>
                  <Field label="Description" className="md:col-span-2"><Input value={o.description ?? ""} onChange={(e) => up({ description: e.target.value })} /></Field>
                </div>)} />
          </Card>
        )}

        {tab === "pricing" && (
          <Card title="Pricing per person (twin sharing)">
            <ListEditor items={p.prices} onChange={(v) => set({ prices: v })} addLabel="Add hotel class"
              blank={(): any => ({ hotel_class: [3, 4, 5].find((c) => !classes.includes(c)) ?? 4, market_price_paise: 0, selling_price_paise: 0 })}
              render={(r: any, up) => (
                <div className="grid gap-2 md:grid-cols-4">
                  <Field label="Hotel class"><Select value={r.hotel_class} onChange={(e) => up({ hotel_class: Number(e.target.value) })}>{[3, 4, 5].map((c) => <option key={c} value={c}>{c}★</option>)}</Select></Field>
                  <Field label="Market price ₹"><Rs value={r.market_price_paise} onChange={(v) => up({ market_price_paise: v ?? 0 })} /></Field>
                  <Field label="Selling price ₹"><Rs value={r.selling_price_paise} onChange={(v) => up({ selling_price_paise: v ?? 0 })} /></Field>
                  <div className="self-end pb-2 text-[13px]">{r.market_price_paise > r.selling_price_paise ? <span className="font-bold text-green-700">Save {formatINR(r.market_price_paise - r.selling_price_paise)}</span> : null}</div>
                  <Field label="Child 6–11 with bed ₹"><Rs value={r.child_with_bed_paise} onChange={(v) => up({ child_with_bed_paise: v })} /></Field>
                  <Field label="Child 2–5 no bed ₹"><Rs value={r.child_without_bed_paise} onChange={(v) => up({ child_without_bed_paise: v })} /></Field>
                  <Field label="Infant ₹"><Rs value={r.infant_paise} onChange={(v) => up({ infant_paise: v })} /></Field>
                  <Field label="Single supplement ₹"><Rs value={r.single_supplement_paise} onChange={(v) => up({ single_supplement_paise: v })} /></Field>
                  <Field label="Valid from"><Input type="date" value={r.valid_from ?? ""} onChange={(e) => up({ valid_from: e.target.value || null })} /></Field>
                  <Field label="Valid to"><Input type="date" value={r.valid_to ?? ""} onChange={(e) => up({ valid_to: e.target.value || null })} /></Field>
                </div>)} />
          </Card>
        )}

        {tab === "departures" && (
          <Card title="Fixed departures" action={<span className="text-[12px] text-muted">Leave empty for flexible dates</span>}>
            <ListEditor items={p.departures} onChange={(v) => set({ departures: v })} addLabel="Add departure"
              blank={(): any => ({ start_date: new Date().toISOString().slice(0, 10), seats_total: p.max_group_size, seats_booked: 0, price_delta_paise: 0, status: "open" })}
              render={(d: any, up) => (
                <div className="grid gap-2 md:grid-cols-5">
                  <Field label="Start date"><Input type="date" value={d.start_date} onChange={(e) => up({ start_date: e.target.value })} /></Field>
                  <Field label="Seats"><Input type="number" value={d.seats_total ?? ""} onChange={(e) => up({ seats_total: e.target.value ? Number(e.target.value) : null })} /></Field>
                  <Field label="Booked"><Input type="number" value={d.seats_booked} onChange={(e) => up({ seats_booked: Number(e.target.value) })} /></Field>
                  <Field label="Price change ₹" hint="per person"><Input type="number" value={paiseToRupees(d.price_delta_paise)} onChange={(e) => up({ price_delta_paise: rupeesToPaise(Number(e.target.value)) })} /></Field>
                  <Field label="Status"><Select value={d.status} onChange={(e) => up({ status: e.target.value })}><option value="open">Open</option><option value="few_left">Few seats left</option><option value="sold_out">Sold out</option><option value="closed">Closed (hidden)</option></Select></Field>
                </div>)} />
          </Card>
        )}

        {tab === "more" && (
          <Card>
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Policy set" hint="payment, cancellation, T&C used on the site and PDF"><Select value={p.policy_set_id ?? ""} onChange={(e) => set({ policy_set_id: e.target.value ? Number(e.target.value) : null })}>
                <option value="">None</option>{sets.data?.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
              <Field label="URL slug"><Input value={p.slug ?? ""} onChange={(e) => set({ slug: e.target.value })} /></Field>
              <Field label="SEO title"><Input value={p.seo_title ?? ""} onChange={(e) => set({ seo_title: e.target.value })} /></Field>
              <Field label="Sort order"><Input type="number" value={p.sort_order} onChange={(e) => set({ sort_order: Number(e.target.value) })} /></Field>
              <Field label="SEO description" className="md:col-span-2"><Textarea value={p.seo_description ?? ""} onChange={(e) => set({ seo_description: e.target.value })} /></Field>
            </div>
          </Card>
        )}
      </fieldset>
    </>
  );
}
