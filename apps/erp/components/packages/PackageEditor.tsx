"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Copy, ExternalLink, Save } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useUnsavedGuard } from "@/lib/useUnsavedGuard";
import Link from "next/link";
import { useSubmitLock } from "@/lib/useSubmitLock";
import { WEB_URL } from "@/lib/utils";
import { offerState, PrivatePill } from "./OfferBrochureCards";
import { Badge, Button, ErrorBox, PageHeader, SkeletonRows, Tabs, useRequiredFields } from "@/components/ui";
import type { Pkg } from "./tabs/shared";
import BasicsTab from "./tabs/BasicsTab";
import RouteTab from "./tabs/RouteTab";
import DaysTab from "./tabs/DaysTab";
import HotelsTab from "./tabs/HotelsTab";
import InclusionsTab from "./tabs/InclusionsTab";
import OptionsTab from "./tabs/OptionsTab";
import PricingTab from "./tabs/PricingTab";
import DeparturesTab from "./tabs/DeparturesTab";
import OfferTab from "./tabs/OfferTab";
import PoliciesSeoTab from "./tabs/PoliciesSeoTab";

const BLANK: Pkg = {
  destination_id: 0, title: "", slug: "", subtitle: "", journey_intro: "", nights: 5, days: 6, trip_type: "group", themes: [], max_group_size: null,
  vehicle: "", flights_included: false, flights_note: "", tour_manager: "", tips_note: "", meals_summary: "", diet_options: ["veg", "nonveg", "jain"],
  visa_note: "", joining_note: "", highlights: [], food_highlights: [], what_to_expect: [], accent: "navy", policy_set_id: null, is_featured: false,
  sort_order: 0, hero_url: "", card_url: "", gallery: [], seo_title: "", seo_description: "",
  offer_label: null, offer_starts_at: null, offer_ends_at: null, visibility: "public",
  brochure_mode: "generated", brochure_url: null, brochure_tagline: null, departure_cities: [], brochure_inclusions: [],
  stops: [], itinerary: [], hotels: [], inclusions: [], exclusions: [], options: [], prices: [], departures: [],
};
const TABS = [
  { key: "basics", label: "Basics" }, { key: "route", label: "Route & stops" }, { key: "days", label: "Day by day" }, { key: "hotels", label: "Hotels" },
  { key: "incl", label: "Inclusions" }, { key: "options", label: "Options & add-ons" }, { key: "pricing", label: "Pricing" },
  { key: "departures", label: "Departures" }, { key: "offer", label: "Offer & brochure" }, { key: "more", label: "Policies & Google" },
];
/** Output-only fields the API computes — never sent back. */
const READ_ONLY = ["id", "uuid", "status", "destination_name", "destination_slug", "is_international", "route", "policies", "created_at", "updated_at", "created_by", "updated_by", "offer_active", "brochure_image", "starting_price_paise", "market_price_paise", "countries", "testimonials"];
/** `leadId`: opened from a lead's "Custom trip" — shows the way back to that lead and "Save & make quote". */
export default function PackageEditor({ id, leadId }: { id: number | null; leadId?: number | null }) {
  const router = useRouter();
  const qc = useQueryClient();
  const { ability } = useAuth();
  const [tab, setTab] = useState("basics");
  const [p, setP] = useState<Pkg>(BLANK);
  const [dirty, setDirty] = useState(false);
  const saving = useSubmitLock();
  const copying = useSubmitLock();
  const publishing = useSubmitLock();
  const loaded = useQuery({ queryKey: ["package", id], queryFn: () => api(`/v1/packages/${id}`), enabled: !!id });
  const dests = useQuery({ queryKey: ["dest-options"], queryFn: () => api("/v1/destinations?page_size=200") });
  const sets = useQuery({ queryKey: ["policy-sets"], queryFn: () => api("/v1/policy-sets") });
  const acts = useQuery({ queryKey: ["activity-options"], queryFn: () => api("/v1/activities?page_size=500") });
  useEffect(() => { if (loaded.data) { setP({ ...BLANK, ...loaded.data }); setDirty(false); } }, [loaded.data]);
  // create/duplicate stay locked until the route changes; release if this editor is reused for the new id
  useEffect(() => { saving.unlock(); copying.unlock(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  const forLead = useQuery({ queryKey: ["lead", String(leadId)], queryFn: () => api(`/v1/leads/${leadId}`), enabled: !!leadId && ability.can("view", "leads") });
  const req = useRequiredFields();
  const set = (patch: Pkg) => {
    setP((x) => ({ ...x, ...patch })); setDirty(true);
    if ("title" in patch) req.touch("title", patch.title);
    if ("destination_id" in patch) req.touch("destination_id", !!patch.destination_id);
  };
  const canEdit = id ? ability.can("update", "packages") : ability.can("create", "packages");
  const nightsTotal = useMemo(() => p.stops.reduce((a: number, s: any) => a + (Number(s.nights) || 0), 0), [p.stops]);
  const classes: number[] = p.prices.map((x: any) => x.hotel_class);

  /** Returns true when saved. New packages navigate to their own URL afterwards (unless `stay`). */
  async function save(opts: { stay?: boolean } = {}): Promise<boolean> {
    const rules = [
      { key: "title", value: p.title, message: "Give the package a title" },
      { key: "destination_id", ok: !!p.destination_id, message: "Choose a destination" },
    ];
    if (!req.check(rules)) { setTab("basics"); toast.error(p.title.trim() ? rules[1].message : rules[0].message); return false; }
    const body: Pkg = { ...p };
    READ_ONLY.forEach((k) => delete body[k]);
    body.stops = p.stops.map((s: any, i: number) => ({ ...s, order: i + 1 }));
    // creating navigates to the new package, so stay locked until then (a second click must never make a copy)
    const r = await saving.run((key) => id ? api(`/v1/packages/${id}`, { method: "PUT", json: body }) : api("/v1/packages", { method: "POST", json: body, idempotencyKey: key }),
      { success: p.status === "published" && p.visibility !== "private" ? "Saved — the website updates within a minute" : "Package saved", error: "Couldn't save", keepLocked: !id && !opts.stay });
    if (r === undefined) return false;
    setDirty(false); qc.invalidateQueries({ queryKey: ["packages"] });
    if (!id) {
      savedId.current = r.id;
      // drop the Back-button catcher before swapping the URL, so Back from the new page goes where it should
      if (!opts.stay) { const to = `/packages/${r.id}${leadId ? `?lead=${leadId}` : ""}`; void guard.release().then(() => router.replace(to)); }
    }
    else { setP({ ...BLANK, ...r }); qc.setQueryData(["package", id], r); }
    return true;
  }
  const savedId = useRef<number | null>(id);
  const guard = useUnsavedGuard(dirty, () => save({ stay: true }));
  async function saveAndPublish() { if (await save()) await setStatus("published", true); }
  async function saveAndQuote() {
    if ((dirty || !id) && !(await save({ stay: true }))) return;
    await guard.release();
    router.push(`/leads/${leadId}?quote=new&package=${savedId.current ?? id}`);
  }
  async function setStatus(status: string, force = false) {
    if (dirty && !force) return toast.error("Save your changes first");
    const r = await publishing.run(() => api(`/v1/packages/${id}/status?status=${status}`, { method: "POST" }),
      { success: status === "published" ? (p.visibility === "private" ? "Marked ready — private trips never show on the website" : "Published — the website updates within a minute") : "Moved back to draft" });
    if (r !== undefined) { setP({ ...BLANK, ...r }); qc.invalidateQueries({ queryKey: ["packages"] }); }
  }
  async function duplicate() {
    if (dirty) return toast.error("Save your changes first, then duplicate");
    const r = await copying.run((key) => api(`/v1/packages/${id}/duplicate`, { method: "POST", idempotencyKey: key }), { success: "Copy created as a draft", keepLocked: true });
    if (r !== undefined) router.push(`/packages/${r.id}`);
  }
  async function geocode(i: number) {
    const s = p.stops[i];
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(`${s.city}${s.country ? `, ${s.country}` : ""}`)}`).then((x) => x.json());
      if (!r[0]) return toast.error("Place not found — type coordinates manually");
      set({ stops: p.stops.map((x: any, j: number) => (j === i ? { ...x, lat: Number(Number(r[0].lat).toFixed(4)), lng: Number(Number(r[0].lon).toFixed(4)) } : x)) });
    } catch { toast.error("Lookup failed — type coordinates manually"); }
  }

  if (id && loaded.isLoading) return <SkeletonRows rows={6} />;
  if (id && loaded.error) return <ErrorBox error={loaded.error} />;
  const isPrivate = p.visibility === "private";
  const offer = offerState(p);
  const canPublish = !!id && ability.can("publish", "packages");
  const publishLabel = isPrivate ? "Mark ready" : "Publish";
  const saveLabel = saving.pending ? "Saving…" : dirty || !id ? "Save changes" : "Saved";
  return (
    <div className="pb-20 md:pb-0">
      {guard.dialog}
      {leadId && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-[12px] border border-violet-200 bg-violet-50 p-3 text-[13px] text-violet-900">
          <p className="min-w-[180px] flex-1">Custom trip for <b>{forLead.data?.customer?.name ?? "this customer"}</b>{forLead.data?.code ? ` (${forLead.data.code})` : ""} — private, never on the website.</p>
          <Link href={`/leads/${leadId}`}><Button size="sm" variant="outline">Back to lead</Button></Link>
          {ability.can("create", "quotes") && <Button size="sm" loading={saving.pending} onClick={saveAndQuote}>Save &amp; make quote</Button>}
        </div>
      )}
      <PageHeader title={p.title || "New package"}
        subtitle={isPrivate ? "Private custom trip — never shown on the website. Use it in quotes, PDFs and brochures for this customer." : p.route || (id ? "" : "Fill in the basics, then add stops, days and prices.")}
        actions={<>
          {isPrivate && <PrivatePill className="self-center" />}
          {offer && <Badge className={`self-center ${offer.cls}`}>{p.offer_label} · {offer.label}</Badge>}
          {p.status && <Badge tone={p.status} className="self-center">{p.status}</Badge>}
          {id && p.status === "published" && !isPrivate && <a href={`${WEB_URL}/packages/${p.slug}`} target="_blank" rel="noreferrer"><Button variant="outline"><ExternalLink className="h-4 w-4" />View on site</Button></a>}
          {id && ability.can("create", "packages") && <Button variant="outline" loading={copying.pending} onClick={duplicate}>{!copying.pending && <Copy className="h-4 w-4" />}Duplicate</Button>}
          {id && ability.can("publish", "packages") && (p.status === "published"
            ? <Button variant="outline" loading={publishing.pending} onClick={() => setStatus("draft")}>{isPrivate ? "Back to draft" : "Unpublish"}</Button>
            : <Button variant="gold" loading={publishing.pending} disabled={saving.pending} onClick={() => (dirty ? saveAndPublish() : setStatus("published"))}>{dirty ? `Save & ${publishLabel.toLowerCase()}` : publishLabel}</Button>)}
          {canEdit && <Button className="hidden md:inline-flex" onClick={() => save()} loading={saving.pending} disabled={!!id && !dirty && !saving.pending}>{!saving.pending && <Save className="h-4 w-4" />}{saveLabel}</Button>}
        </>} />
      {canEdit && (
        <div className="fixed inset-x-0 bottom-0 z-30 flex gap-2 border-t border-line bg-white/95 p-3 backdrop-blur md:hidden">
          <Button className="flex-1" onClick={() => save()} loading={saving.pending} disabled={!!id && !dirty && !saving.pending}>{saveLabel}</Button>
          {canPublish && p.status !== "published" && <Button variant="gold" className="flex-1" loading={publishing.pending} disabled={saving.pending} onClick={() => (dirty ? saveAndPublish() : setStatus("published"))}>{dirty ? `Save & ${publishLabel.toLowerCase()}` : publishLabel}</Button>}
        </div>
      )}
      <Tabs tabs={TABS} value={tab} onChange={setTab} />
      <fieldset disabled={!canEdit} className="mt-4">
        {tab === "basics" && <BasicsTab p={p} set={set} destinations={dests.data?.items ?? []} nightsTotal={nightsTotal} errors={req.errors} reg={req.reg} />}
        {tab === "route" && <RouteTab p={p} set={set} nightsTotal={nightsTotal} geocode={geocode} />}
        {tab === "days" && <DaysTab p={p} set={set} />}
        {tab === "hotels" && <HotelsTab p={p} set={set} classes={classes} />}
        {tab === "incl" && <InclusionsTab p={p} set={set} />}
        {tab === "options" && <OptionsTab p={p} set={set} activities={acts.data?.items ?? []} />}
        {tab === "pricing" && <PricingTab p={p} set={set} classes={classes} />}
        {tab === "departures" && <DeparturesTab p={p} set={set} />}
        {tab === "offer" && <OfferTab p={p} set={set} dirty={dirty} />}
        {tab === "more" && <PoliciesSeoTab p={p} set={set} policySets={sets.data ?? []} />}
      </fieldset>
    </div>
  );
}
