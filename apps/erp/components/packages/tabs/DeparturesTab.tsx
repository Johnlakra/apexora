"use client";
import { paiseToRupees, rupeesToPaise } from "@apexora/shared";
import { Card, Field, Input, Select } from "@/components/ui";
import ListEditor from "../ListEditor";
import type { TabProps } from "./shared";

export default function DeparturesTab({ p, set }: TabProps) {
  return (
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
  );
}
