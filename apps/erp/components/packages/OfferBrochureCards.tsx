"use client";
import { toast } from "sonner";
import { BedDouble, Bus, Camera, Copy, ExternalLink, FileCheck2, Lock, MessageCircle, Plane, ShieldCheck, UserRound, Utensils } from "lucide-react";
import { formatINR, paiseToRupees, rupeesToPaise } from "@apexora/shared";
import ImageField from "@/components/ImageField";
import { Badge, Button, Card, Chip, ChipsInput, Field, Input } from "@/components/ui";
import { brochureBlocker, brochureLink, brochureMessage, canPreviewBrochure, useBrochurePreview, whatsappShare } from "./brochure";

type Pkg = Record<string, any>;
type Props = { p: Pkg; set: (patch: Pkg) => void; dirty: boolean };

export const INCLUSIONS: { key: string; label: string; icon: any }[] = [
  { key: "flights", label: "Flights", icon: Plane }, { key: "hotels", label: "Hotels", icon: BedDouble }, { key: "transfers", label: "Transfers", icon: Bus },
  { key: "sightseeing", label: "Sightseeing", icon: Camera }, { key: "meals", label: "Meals", icon: Utensils }, { key: "visa", label: "Visa", icon: FileCheck2 },
  { key: "insurance", label: "Insurance", icon: ShieldCheck }, { key: "tour_manager", label: "Tour manager", icon: UserRound },
];

export function PrivatePill({ className = "" }: { className?: string }) {
  return <span className={`inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-bold text-violet-800 ${className}`}><Lock className="h-3 w-3" />Private — custom trip</span>;
}

/** ISO datetime ⇄ local yyyy-mm-dd for <input type=date>. Start = beginning of the day, end = end of the day (local). */
const toDateInput = (iso?: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const fromDateInput = (v: string, end = false) => (v ? new Date(`${v}T${end ? "23:59:59" : "00:00:00"}`).toISOString() : null);

export function offerState(p: { offer_label?: string | null; offer_starts_at?: string | null; offer_ends_at?: string | null }, now = new Date()) {
  if (!p.offer_label?.trim()) return null;
  if (p.offer_starts_at && new Date(p.offer_starts_at) > now) return { label: "Scheduled", cls: "bg-blue-50 text-blue-700" };
  if (p.offer_ends_at && new Date(p.offer_ends_at) < now) return { label: "Expired", cls: "bg-zinc-100 text-zinc-600" };
  return { label: "Active", cls: "bg-green-50 text-green-700" };
}

/** R26 seasonal special: badge text + dates. The special price itself is Market price (struck) → Selling price in Pricing. */
export function OfferCard({ p, set }: Props) {
  const st = offerState(p);
  const low = (p.prices ?? []).reduce((a: any, r: any) => (!a || r.selling_price_paise < a.selling_price_paise ? r : a), null);
  return (
    <Card title="Special offer" action={st ? <Badge className={st.cls}>{st.label}</Badge> : <Badge>No offer</Badge>}>
      <p className="mb-4 text-[13px] text-muted">Running a seasonal deal (e.g. Valentine&apos;s, Diwali)? Add a badge and dates. While the offer is active the package shows the badge and appears in the website&apos;s “Special offers” section. It disappears by itself when the end date passes.</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Badge text" className="sm:col-span-3"><Input value={p.offer_label ?? ""} maxLength={60} placeholder="Valentine's Special" onChange={(e) => set({ offer_label: e.target.value || null })} /></Field>
        <Field label="Starts on" hint="(empty = now)"><Input type="date" value={toDateInput(p.offer_starts_at)} onChange={(e) => set({ offer_starts_at: fromDateInput(e.target.value) })} /></Field>
        <Field label="Ends on" hint="(last day)"><Input type="date" value={toDateInput(p.offer_ends_at)} min={toDateInput(p.offer_starts_at) || undefined} onChange={(e) => set({ offer_ends_at: fromDateInput(e.target.value, true) })} /></Field>
        <div className="flex items-end">{p.offer_label && <Button type="button" variant="ghost" onClick={() => set({ offer_label: null, offer_starts_at: null, offer_ends_at: null })}>Remove offer</Button>}</div>
      </div>
      <div className="mt-4 rounded-[10px] bg-sand/60 p-3 text-[13px]">
        <p><b>Special price</b> — the website strikes the normal price through and shows the offer price.</p>
        {low ? (
          <div className="mt-2 grid grid-cols-2 gap-2 sm:max-w-md">
            <Field label={`Normal price (${low.hotel_class}★) ₹`}><Input type="number" min={0} value={low.market_price_paise ? paiseToRupees(low.market_price_paise) : ""}
              onChange={(e) => set({ prices: p.prices.map((r: any) => (r === low ? { ...r, market_price_paise: rupeesToPaise(Number(e.target.value || 0)) } : r)) })} /></Field>
            <Field label="Offer price ₹"><Input type="number" min={0} value={low.selling_price_paise ? paiseToRupees(low.selling_price_paise) : ""}
              onChange={(e) => set({ prices: p.prices.map((r: any) => (r === low ? { ...r, selling_price_paise: rupeesToPaise(Number(e.target.value || 0)) } : r)) })} /></Field>
            {low.market_price_paise > low.selling_price_paise && <p className="col-span-2 font-bold text-green-700">Customers save {formatINR(low.market_price_paise - low.selling_price_paise)} per person.</p>}
            {(p.prices?.length ?? 0) > 1 && <p className="col-span-2 text-[12px] text-muted">This is the cheapest class. Other classes are in the Pricing tab.</p>}
          </div>
        ) : <p className="mt-1 text-muted">Add a price in the Pricing tab first.</p>}
      </div>
    </Card>
  );
}

/** R29 one-image brochure: generated from the package or the owner's own uploaded design. */
export function BrochureCard({ p, set, dirty }: Props) {
  const mode = p.brochure_mode === "uploaded" ? "uploaded" : "generated";
  const link = brochureLink(p);
  const blocker = brochureBlocker(p);
  const canPreview = canPreviewBrochure(p);
  const preview = useBrochurePreview();
  const incl: string[] = p.brochure_inclusions ?? [];
  const copy = () => link && navigator.clipboard.writeText(link).then(() => toast.success("Brochure link copied — paste it in WhatsApp"));
  return (
    <Card title="Brochure (one image)">
      <p className="mb-4 text-[13px] text-muted">Send it on WhatsApp during a call, post it as an Instagram status, or print it.</p>
      <fieldset className="mb-4 grid gap-2 sm:grid-cols-2">
        <legend className="sr-only">Brochure type</legend>
        {([["generated", "Make it from this package", "Photo, price, day-by-day and inclusions are filled in automatically."], ["uploaded", "Upload my own image", "Use a design you made in Canva or elsewhere."]] as const).map(([k, t, d]) => (
          <label key={k} className={`flex cursor-pointer gap-3 rounded-[12px] border p-3 ${mode === k ? "border-gold bg-gold/5 ring-1 ring-gold" : "border-line"}`}>
            <input type="radio" name="brochure_mode" className="mt-1 accent-[var(--color-navy)]" checked={mode === k} onChange={() => set({ brochure_mode: k })} />
            <span><b className="text-navy">{t}</b><span className="block text-[12px] text-muted">{d}</span></span>
          </label>
        ))}
      </fieldset>

      {mode === "uploaded" ? (
        <ImageField label="Your brochure image" hint="(JPG/PNG, portrait 1080×1350 works best)" tag="brochures" value={p.brochure_url} onChange={(v) => set({ brochure_url: v || null })} />
      ) : (
        <div className="grid gap-4">
          <Field label="Small line above the title" hint="(optional, up to 40 letters — e.g. Discover, Chalo, Magical)">
            <Input value={p.brochure_tagline ?? ""} maxLength={40} placeholder="Discover" onChange={(e) => set({ brochure_tagline: e.target.value || null })} /></Field>
          <div><span className="mb-1 block text-[12px] font-bold text-muted">Departure cities <span className="font-normal text-muted/70">(type a city and press Enter)</span></span>
            <ChipsInput label="Departure cities" placeholder="Delhi, Mumbai…" value={p.departure_cities ?? []} onChange={(v) => set({ departure_cities: v })} /></div>
          <div><span className="mb-1 block text-[12px] font-bold text-muted">What&apos;s included (icons on the brochure)</span>
            <div className="flex flex-wrap gap-1.5">{INCLUSIONS.map(({ key, label, icon: I }) => {
              const on = incl.includes(key);
              return <Chip key={key} on={on} onClick={() => set({ brochure_inclusions: on ? incl.filter((x) => x !== key) : [...incl, key] })}><I className="h-3.5 w-3.5" />{label}</Chip>;
            })}</div></div>
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
        {link ? <>
          <a href={link} target="_blank" rel="noreferrer"><Button type="button" variant="gold"><ExternalLink className="h-4 w-4" />Preview brochure</Button></a>
          <a href={whatsappShare(brochureMessage(p.title || "trip", link))} target="_blank" rel="noreferrer"><Button type="button" variant="outline"><MessageCircle className="h-4 w-4" />Send on WhatsApp</Button></a>
          <Button type="button" variant="outline" onClick={copy}><Copy className="h-4 w-4" />Copy link</Button>
        </> : canPreview ? <>
          {/* draft / private: staff-only preview through a fresh 30-minute link; sharing waits for publishing */}
          <Button type="button" variant="gold" loading={preview.pendingId === p.id} onClick={() => preview.open(p)}>{preview.pendingId !== p.id && <ExternalLink className="h-4 w-4" />}Preview brochure</Button>
          <Button type="button" variant="outline" disabled title={blocker ?? ""}><MessageCircle className="h-4 w-4" />Send on WhatsApp</Button>
          <Button type="button" variant="outline" disabled title={blocker ?? ""}><Copy className="h-4 w-4" />Copy link</Button>
          <p className="w-full text-[12px] text-muted">{blocker}</p>
        </> : <p className="text-[13px] text-muted">{blocker}</p>}
        {dirty && (link || canPreview) && <p className="w-full text-[12px] text-amber-800">You have unsaved changes — save first, the brochure shows the last saved version.</p>}
      </div>
    </Card>
  );
}
