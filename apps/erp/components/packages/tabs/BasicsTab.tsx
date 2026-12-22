"use client";
import ImageField from "@/components/ImageField";
import MultiImageField from "@/components/MultiImageField";
import { Card, Checkbox, Field, Input, Select, Textarea } from "@/components/ui";
import { lines, type TabProps } from "./shared";

type Props = TabProps & {
  destinations: { id: number; name: string }[];
  nightsTotal: number;
  /** inline required-field messages (title, destination_id) */ errors: Record<string, string>;
  /** focus refs for the required fields */ reg: (key: string) => (el: HTMLElement | null) => void;
};

export default function BasicsTab({ p, set, destinations, nightsTotal, errors, reg }: Props) {
  return (
    <Card>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Title" required error={errors.title}><Input ref={reg("title")} aria-required aria-invalid={!!errors.title || undefined} value={p.title} onChange={(e) => set({ title: e.target.value })} /></Field>
        <Field label="Destination" required error={errors.destination_id}><Select ref={reg("destination_id")} aria-required aria-invalid={!!errors.destination_id || undefined} value={p.destination_id || ""} onChange={(e) => set({ destination_id: Number(e.target.value) })}>
          <option value="">Choose</option>{destinations.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></Field>
        <Field label="Subtitle" className="md:col-span-2"><Input value={p.subtitle ?? ""} onChange={(e) => set({ subtitle: e.target.value })} /></Field>
        <Field label="The journey (intro paragraph)" className="md:col-span-2"><Textarea rows={4} value={p.journey_intro ?? ""} onChange={(e) => set({ journey_intro: e.target.value })} /></Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Nights" hint={nightsTotal !== p.nights ? `(stops add up to ${nightsTotal})` : ""}><Input type="number" value={p.nights} onChange={(e) => set({ nights: Number(e.target.value) })} /></Field>
          <Field label="Days"><Input type="number" value={p.days} onChange={(e) => set({ days: Number(e.target.value) })} /></Field>
          <Field label="Max group"><Input type="number" value={p.max_group_size ?? ""} onChange={(e) => set({ max_group_size: e.target.value ? Number(e.target.value) : null })} /></Field>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field label="Trip type"><Select value={p.trip_type} onChange={(e) => set({ trip_type: e.target.value })}><option value="group">Group departure</option><option value="private">Private</option><option value="fit">Customised (FIT)</option></Select></Field>
          <Field label="Show on website?"><Select value={p.visibility ?? "public"} onChange={(e) => set({ visibility: e.target.value })}><option value="public">Yes — public package</option><option value="private">No — private custom trip</option></Select></Field>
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
        <div className="md:col-span-2"><MultiImageField label="Photo gallery" hint="(shown on the package page)" tag="packages" value={p.gallery ?? []} onChange={(v) => set({ gallery: v })} /></div>
        <Field label="Highlights" hint="one per line"><Textarea rows={6} value={p.highlights.join("\n")} onChange={(e) => set({ highlights: lines(e.target.value) })} /></Field>
        <Field label="Food highlights" hint="one per line"><Textarea rows={6} value={p.food_highlights.join("\n")} onChange={(e) => set({ food_highlights: lines(e.target.value) })} /></Field>
        <Field label="What to expect (this package)" hint="one per line" className="md:col-span-2"><Textarea rows={3} value={p.what_to_expect.join("\n")} onChange={(e) => set({ what_to_expect: lines(e.target.value) })} /></Field>
      </div>
    </Card>
  );
}
