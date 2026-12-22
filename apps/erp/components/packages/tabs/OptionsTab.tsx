"use client";
import { Card, Checkbox, Field, Input, Select } from "@/components/ui";
import ListEditor from "../ListEditor";
import { Rs, slugKey, type TabProps } from "./shared";

type Activity = { id: number; name: string; category: string; default_price_paise: number };
type Props = TabProps & { activities: Activity[] };

export default function OptionsTab({ p, set, activities }: Props) {
  return (
    <Card title="Options & add-ons" action={<span className="max-w-md text-right text-[12px] text-muted">Default options are already in the base price. Options sharing a group are either/or (e.g. Louvre ↔ Disneyland).</span>}>
      <ListEditor items={p.options} onChange={(v) => set({ options: v.map((x: any, i: number) => ({ ...x, sort_order: i })) })} addLabel="Add option"
        blank={(): any => ({ key: `option-${p.options.length + 1}`, label: "", category: "sightseeing", day_number: null, price_adult_paise: 0, price_child_paise: null, default_selected: false, group_key: null, description: "" })}
        render={(o: any, up) => (
          <div className="grid gap-2 md:grid-cols-4">
            <Field label="Label" className="md:col-span-2"><Input value={o.label} onChange={(e) => up({ label: e.target.value, ...(!o.id && (!o.key || /^option-\d+$/.test(o.key) || o.key === slugKey(o.label)) ? { key: slugKey(e.target.value) || o.key } : {}) })} /></Field>
            <Field label="From library"><Select value={o.activity_id ?? ""} onChange={(e) => {
              const a = activities.find((x: any) => x.id === Number(e.target.value));
              up(a ? { activity_id: a.id, label: o.label || a.name, category: a.category, price_adult_paise: o.price_adult_paise || a.default_price_paise } : { activity_id: null });
            }}><option value="">—</option>{activities.map((a: any) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
            <Field label="Category"><Select value={o.category} onChange={(e) => up({ category: e.target.value })}>{["sightseeing", "adventure", "food", "culture", "pilgrimage", "shopping", "transfer", "upgrade"].map((c) => <option key={c}>{c}</option>)}</Select></Field>
            <Field label="Day"><Select value={o.day_number ?? ""} onChange={(e) => up({ day_number: e.target.value ? Number(e.target.value) : null })}><option value="">—</option>{p.itinerary.map((d: any) => <option key={d.day_number} value={d.day_number}>Day {d.day_number}</option>)}</Select></Field>
            <Field label="Adult price ₹"><Rs value={o.price_adult_paise} onChange={(v) => up({ price_adult_paise: v ?? 0 })} /></Field>
            <Field label="Child price ₹" hint="blank = adult"><Rs value={o.price_child_paise} onChange={(v) => up({ price_child_paise: v })} /></Field>
            <Field label="Either/or group" hint="optional"><Input value={o.group_key ?? ""} placeholder="paris-day6" onChange={(e) => up({ group_key: e.target.value || null })} /></Field>
            <div className="flex items-end pb-2"><Checkbox label="Included by default" checked={o.default_selected} onChange={(v) => up({ default_selected: v })} /></div>
            <Field label="Description" className="md:col-span-2"><Input value={o.description ?? ""} onChange={(e) => up({ description: e.target.value })} /></Field>
          </div>)} />
    </Card>
  );
}
