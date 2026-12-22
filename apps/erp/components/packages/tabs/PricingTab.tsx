"use client";
import { formatINR } from "@apexora/shared";
import { Card, Field, Input, Select } from "@/components/ui";
import ListEditor from "../ListEditor";
import { Rs, type TabProps } from "./shared";

type Props = TabProps & { /** hotel classes already priced (a new row picks the first free one) */ classes: number[] };

export default function PricingTab({ p, set, classes }: Props) {
  return (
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
  );
}
