"use client";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { usePackageOptions } from "@/lib/packageOptions";
import { useSubmitLock } from "@/lib/useSubmitLock";
import { Button, Card, Dialog, Field, Input, Select } from "@/components/ui";

const BUDGETS = ["Under ₹50,000", "₹50,000 – 1 lakh", "₹1 – 2 lakh", "₹2 – 4 lakh", "₹4 lakh+"];
const travellers = (l: any) => `${l.adults} adult${l.adults === 1 ? "" : "s"}${l.children ? `, ${l.children} child${l.children === 1 ? "" : "ren"}${l.child_ages?.length ? ` (${l.child_ages.join(", ")})` : ""}` : ""}`;

/** Compact trip summary + Edit (travellers, when, package/destination, budget) via PUT /v1/leads/{id}. */
export default function TripCard({ l, onSaved }: { l: any; onSaved: () => void }) {
  const { ability } = useAuth();
  const [edit, setEdit] = useState(false);
  const rows: [string, string | null | undefined][] = [
    ["Package", l.package_title ?? (l.destination_name ? `${l.destination_name} (no package yet)` : null)],
    ["When", l.travel_date ?? l.travel_month], ["Travellers", travellers(l)], ["Budget", l.budget_band],
  ];
  return (
    <Card title="Trip" action={ability.can("update", "leads") && <Button size="sm" variant="outline" onClick={() => setEdit(true)}><Pencil className="h-4 w-4" />Edit</Button>}>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-[13px] sm:grid-cols-4">
        {rows.map(([k, v]) => <div key={k}><dt className="text-[11px] font-bold uppercase tracking-wider text-muted">{k}</dt><dd className="font-bold">{v || "—"}</dd></div>)}
      </dl>
      {l.message && <p className="mt-3 rounded-[10px] bg-sand/60 p-3 text-[13px]">“{l.message}”</p>}
      {edit && <EditTripDialog l={l} onClose={() => setEdit(false)} onSaved={onSaved} />}
    </Card>
  );
}

function EditTripDialog({ l, onClose, onSaved }: { l: any; onClose: () => void; onSaved: () => void }) {
  const qc = useQueryClient();
  const lock = useSubmitLock();
  const pkgs = usePackageOptions();
  const dests = useQuery({ queryKey: ["dest-options"], queryFn: () => api("/v1/destinations?page_size=200") });
  const [dirty, setDirty] = useState(false);
  const [v, setV] = useState({
    package_id: l.package_id ? String(l.package_id) : "", destination_id: l.destination_id ? String(l.destination_id) : "",
    travel_month: l.travel_month ?? "", travel_date: l.travel_date ?? "", adults: l.adults ?? 2, ages: (l.child_ages ?? []).join(", "), budget_band: l.budget_band ?? "",
  });
  const up = (patch: Partial<typeof v>) => { setV({ ...v, ...patch }); setDirty(true); };
  const ages = v.ages.split(",").map((s: string) => s.trim()).filter(Boolean).map(Number).filter((n: number) => !Number.isNaN(n));
  const pkg = pkgs.data?.find((p) => String(p.id) === v.package_id);

  const save = async () => {
    const r = await lock.run(() => api(`/v1/leads/${l.id}`, { method: "PUT", json: {
      package_id: v.package_id ? Number(v.package_id) : null,
      destination_id: pkg ? pkg.destination_id : v.destination_id ? Number(v.destination_id) : null,
      travel_month: v.travel_month || null, travel_date: v.travel_date || null,
      adults: Number(v.adults) || 1, children: ages.length, child_ages: ages, budget_band: v.budget_band || null } }), { success: "Trip updated" });
    if (r !== undefined) { qc.invalidateQueries({ queryKey: ["leads"] }); onSaved(); onClose(); }
  };
  return (
    <Dialog open dirty={dirty} onClose={() => !lock.pending && onClose()} title="Edit trip">
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <Field label="Package" className="sm:col-span-2"><Select value={v.package_id} onChange={(e) => up({ package_id: e.target.value })}>
          <option value="">— Not decided —</option>{pkgs.data?.filter((p) => p.status !== "archived" || String(p.id) === v.package_id).map((p) => <option key={p.id} value={p.id}>{p.title}{p.visibility === "private" ? " (custom trip)" : ""}</option>)}</Select></Field>
        {!v.package_id && <Field label="Destination" className="sm:col-span-2"><Select value={v.destination_id} onChange={(e) => up({ destination_id: e.target.value })}>
          <option value="">— Not decided —</option>{dests.data?.items.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></Field>}
        <Field label="Travel month"><Input type="month" value={v.travel_month} onChange={(e) => up({ travel_month: e.target.value })} /></Field>
        <Field label="Exact date" hint="(if known)"><Input type="date" value={v.travel_date} onChange={(e) => up({ travel_date: e.target.value })} /></Field>
        <Field label="Adults" required><Input type="number" min={1} required value={v.adults} onChange={(e) => up({ adults: Number(e.target.value) })} /></Field>
        <Field label="Children's ages" hint="(e.g. 8, 4)"><Input value={v.ages} inputMode="numeric" onChange={(e) => up({ ages: e.target.value })} /></Field>
        <Field label="Budget" className="sm:col-span-2"><Select value={v.budget_band} onChange={(e) => up({ budget_band: e.target.value })}>
          <option value="">— Not discussed —</option>{[...new Set([...(v.budget_band ? [v.budget_band] : []), ...BUDGETS])].map((b) => <option key={b}>{b}</option>)}</Select></Field>
        <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" variant="outline" disabled={lock.pending} onClick={onClose}>Cancel</Button><Button loading={lock.pending}>Save trip</Button></div>
      </form>
    </Dialog>
  );
}
