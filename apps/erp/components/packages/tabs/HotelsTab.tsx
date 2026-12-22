"use client";
import { Card, Checkbox, Input } from "@/components/ui";
import type { TabProps } from "./shared";

type Props = TabProps & { /** hotel classes that have a price row */ classes: number[] };

export default function HotelsTab({ p, set, classes }: Props) {
  return (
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
  );
}
