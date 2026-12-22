"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { formatINR } from "@apexora/shared";
import { api, qs } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useSubmitLock } from "@/lib/useSubmitLock";
import type { DepartureRow, Page } from "@/lib/types";
import Guard from "@/components/Guard";
import { Badge, Button, Checkbox, Empty, ErrorBox, Input, PageHeader, Select, SkeletonRows } from "@/components/ui";

const STATUS: Record<string, { label: string; cls: string }> = {
  open: { label: "Open", cls: "bg-green-50 text-green-700" }, few_left: { label: "Few seats left", cls: "bg-amber-50 text-amber-800" },
  sold_out: { label: "Sold out", cls: "bg-red-50 text-red-700" }, closed: { label: "Closed (hidden)", cls: "bg-zinc-100 text-zinc-700" },
};
const day = (d: string) => new Date(`${d}T00:00:00`);
const fmt = (d: string, year = false) => day(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}) });
const monthKey = (d: string) => d.slice(0, 7);
const monthLabel = (k: string) => day(`${k}-01`).toLocaleDateString("en-IN", { month: "long", year: "numeric" });

/** One departure, editable in place: seats total / booked and status. Saves with PATCH /v1/departures/{id}. */
function DepartureItem({ d, canEdit }: { d: DepartureRow; canEdit: boolean }) {
  const qc = useQueryClient();
  const lock = useSubmitLock();
  const [v, setV] = useState({ seats_total: d.seats_total, seats_booked: d.seats_booked, status: d.status });
  const dirty = v.seats_total !== d.seats_total || v.seats_booked !== d.seats_booked || v.status !== d.status;
  const left = v.seats_total == null ? null : Math.max(0, v.seats_total - v.seats_booked);
  const tooMany = v.seats_total != null && v.seats_booked > v.seats_total;
  const save = () => lock.run(() => api<DepartureRow>(`/v1/departures/${d.id}`, { method: "PATCH", json: v }), { success: "Departure updated" })
    .then((r) => { if (r) { setV({ seats_total: r.seats_total, seats_booked: r.seats_booked, status: r.status }); qc.invalidateQueries({ queryKey: ["departures"] }); } });
  const st = STATUS[v.status] ?? { label: v.status, cls: "" };
  return (
    <li className="grid gap-3 p-3 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_auto] sm:items-center">
      <div className="min-w-0">
        <Link href={`/packages/${d.package_id}`} className="font-bold text-navy hover:underline">{d.package_title}</Link>
        <p className="text-[12px] text-muted">{fmt(d.start_date)} – {fmt(d.end_date, true)}{d.destination_name ? ` · ${d.destination_name}` : ""}
          {d.from_price_paise ? ` · from ${formatINR(d.from_price_paise)}` : ""}{d.package_status !== "published" ? ` · package is ${d.package_status}` : ""}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        <label className="flex items-center gap-1"><span className="text-muted">Seats</span>
          <Input type="number" min={0} className="h-9 w-16 px-2" disabled={!canEdit} aria-label="Total seats" value={v.seats_total ?? ""} onChange={(e) => setV({ ...v, seats_total: e.target.value === "" ? null : Number(e.target.value) })} /></label>
        <label className="flex items-center gap-1"><span className="text-muted">Booked</span>
          <Input type="number" min={0} className="h-9 w-16 px-2" disabled={!canEdit} aria-label="Seats booked" value={v.seats_booked} onChange={(e) => setV({ ...v, seats_booked: Number(e.target.value || 0) })} /></label>
        <span className={`font-bold ${tooMany ? "text-red-700" : left !== null && left <= 3 ? "text-amber-800" : "text-green-700"}`}>
          {tooMany ? "Overbooked" : left === null ? "No limit" : `${left} left`}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {canEdit ? <Select className="h-9 w-40" aria-label="Status" value={v.status} onChange={(e) => setV({ ...v, status: e.target.value })}>
          {Object.entries(STATUS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}</Select> : <Badge className={st.cls}>{st.label}</Badge>}
        {canEdit && dirty && <Button size="sm" loading={lock.pending} disabled={tooMany} onClick={save}>Save</Button>}
      </div>
    </li>
  );
}

function Departures() {
  const { ability } = useAuth();
  const [past, setPast] = useState(false);
  const [pkg, setPkg] = useState("");
  const q = useQuery({ queryKey: ["departures", past], queryFn: () => api<Page<DepartureRow>>(`/v1/departures${qs({ include_past: past || undefined, page_size: 500 })}`) });
  const items = useMemo(() => (q.data?.items ?? []).filter((d) => !pkg || String(d.package_id) === pkg), [q.data, pkg]);
  const pkgs = useMemo(() => [...new Map((q.data?.items ?? []).map((d) => [d.package_id, d.package_title])).entries()], [q.data]);
  const groups = useMemo(() => {
    const m = new Map<string, DepartureRow[]>();
    [...items].sort((a, b) => a.start_date.localeCompare(b.start_date)).forEach((d) => m.set(monthKey(d.start_date), [...(m.get(monthKey(d.start_date)) ?? []), d]));
    return [...m.entries()];
  }, [items]);
  const canEdit = ability.can("update", "packages");

  return (
    <>
      <PageHeader title="Fixed departures" subtitle="Group tours with set dates. Update seats as people book — the website shows seats left."
        actions={ability.can("create", "packages") && <Link href="/packages"><Button variant="outline"><Plus className="h-4 w-4" />Add dates in a package</Button></Link>} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Select className="w-full sm:w-72" aria-label="Package" value={pkg} onChange={(e) => setPkg(e.target.value)}>
          <option value="">All packages</option>{pkgs.map(([id, t]) => <option key={id} value={id}>{t}</option>)}</Select>
        <Checkbox label="Show past dates" checked={past} onChange={setPast} />
      </div>
      {q.isLoading ? <SkeletonRows /> : q.error ? <ErrorBox error={q.error} /> : !groups.length ? (
        <Empty title={pkg ? "No dates for this package" : "No fixed departures yet"}>
          Open a group package, go to the <b>Departures</b> tab and add the start dates and seats. They appear here and on the website.
          {ability.can("update", "packages") && <div className="mt-3"><Link href="/packages"><Button>Choose a package</Button></Link></div>}
        </Empty>
      ) : (
        <div className="space-y-5">
          {groups.map(([k, rows]) => (
            <section key={k}>
              <h2 className="mb-2 flex items-baseline gap-2 text-[22px] text-navy">{monthLabel(k)} <span className="font-sans text-[12px] text-muted">{rows.length} departure{rows.length === 1 ? "" : "s"}</span></h2>
              <ul className="divide-y divide-line rounded-[14px] border border-line bg-white">{rows.map((d) => <DepartureItem key={d.id} d={d} canEdit={canEdit} />)}</ul>
            </section>
          ))}
          {q.data && q.data.total > q.data.items.length && <p className="text-[12px] text-muted">Showing the first {q.data.items.length} of {q.data.total} departures.</p>}
        </div>
      )}
    </>
  );
}
export default function Page() { return <Guard module="packages"><Departures /></Guard>; }
