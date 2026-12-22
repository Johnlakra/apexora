"use client";
import { MapPin } from "lucide-react";
import ImageField from "@/components/ImageField";
import { Button, Card, Field, Input } from "@/components/ui";
import ListEditor from "../ListEditor";
import type { TabProps } from "./shared";

type Props = TabProps & { nightsTotal: number; /** look the stop's city up on the map */ geocode: (index: number) => void };

export default function RouteTab({ p, set, nightsTotal, geocode }: Props) {
  return (
    <Card title="Route & stops" action={<span className="text-[12px] text-muted">Stops appear numbered on the map in this order · total {nightsTotal} nights</span>}>
      <ListEditor items={p.stops} onChange={(v) => set({ stops: v })} addLabel="Add stop" empty="No stops yet — add each city where travellers stay."
        blank={(): any => ({ order: p.stops.length + 1, city: "", country: "", lat: 0, lng: 0, nights: 1, image_url: "" })}
        render={(s: any, up, i) => (
          <div className="grid gap-2 md:grid-cols-[28px_1.2fr_1fr_90px_auto] md:items-end">
            <span className="grid h-7 w-7 place-items-center rounded-full bg-gold text-[12px] font-bold text-night">{i + 1}</span>
            <Field label="City"><Input value={s.city} onChange={(e) => up({ city: e.target.value })} /></Field>
            <Field label="Country"><Input value={s.country ?? ""} onChange={(e) => up({ country: e.target.value })} /></Field>
            <Field label="Nights"><Input type="number" min={0} value={s.nights} onChange={(e) => up({ nights: Number(e.target.value) })} /></Field>
            <Button type="button" variant="outline" onClick={() => geocode(i)} title="Place this stop on the map"><MapPin className="h-4 w-4" />{s.lat || s.lng ? "Found on map ✓" : "Find on map"}</Button>
            <details className="text-[12px] md:col-span-5"><summary className="cursor-pointer text-muted">Advanced: exact map position</summary>
              <div className="mt-2 grid max-w-sm grid-cols-2 gap-2">
                <Field label="Latitude"><Input type="number" step="0.0001" value={s.lat} onChange={(e) => up({ lat: Number(e.target.value) })} /></Field>
                <Field label="Longitude"><Input type="number" step="0.0001" value={s.lng} onChange={(e) => up({ lng: Number(e.target.value) })} /></Field>
              </div></details>
            <div className="md:col-span-5"><ImageField value={s.image_url} onChange={(v) => up({ image_url: v })} /></div>
          </div>
        )} />
    </Card>
  );
}
