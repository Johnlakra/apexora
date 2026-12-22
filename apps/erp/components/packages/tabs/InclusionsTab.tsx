"use client";
import { Card, Input, Select } from "@/components/ui";
import ListEditor from "../ListEditor";
import type { TabProps } from "./shared";

export default function InclusionsTab({ p, set }: TabProps) {
  return (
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
  );
}
