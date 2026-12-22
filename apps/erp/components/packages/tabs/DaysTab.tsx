"use client";
import { Card, Checkbox, Field, Input, Select, Textarea } from "@/components/ui";
import ListEditor from "../ListEditor";
import type { TabProps } from "./shared";

export default function DaysTab({ p, set }: TabProps) {
  return (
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
  );
}
