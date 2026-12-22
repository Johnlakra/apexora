"use client";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { formatINR, rupeesToPaise } from "@apexora/shared";
import { api } from "@/lib/api";
import { useSubmitLock } from "@/lib/useSubmitLock";
import { usePackageOptions } from "@/lib/packageOptions";
import { Button, Checkbox, Dialog, Field, Input, Select, Spinner, Textarea } from "@/components/ui";

/** Staff quote editor: start from the lead's package/selection, change class, travellers, options, add an adjustment, save as a new version. */
export default function QuoteBuilder({ lead, onClose, onCreated, defaultPackageId }: { lead: any; onClose: () => void; onCreated: (q: any) => void; /** e.g. the custom trip just built for this lead */ defaultPackageId?: number | null }) {
  const pkgs = usePackageOptions();
  const [pkgId, setPkgId] = useState<number | null>(defaultPackageId ?? lead.package_id);
  const pkg = useQuery({ queryKey: ["package", pkgId], queryFn: () => api(`/v1/packages/${pkgId}`), enabled: !!pkgId });
  const [hotelClass, setHotelClass] = useState(4);
  const [adults, setAdults] = useState(lead.adults || 2);
  const [ages, setAges] = useState<string>((lead.child_ages ?? []).join(", "));
  const [singles, setSingles] = useState(0);
  const [opts, setOpts] = useState<string[] | null>(null);
  const [adj, setAdj] = useState({ amount: "", label: "" });
  const [notes, setNotes] = useState("");
  const [valid, setValid] = useState(7);
  const [preview, setPreview] = useState<any>(null);
  const lock = useSubmitLock();

  useEffect(() => {
    if (!pkg.data) return;
    const classes = pkg.data.prices.map((p: any) => p.hotel_class);
    if (!classes.includes(hotelClass)) setHotelClass(classes[0]);
    setOpts(pkg.data.options.filter((o: any) => o.default_selected).map((o: any) => o.key));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pkg.data]);

  const selection = useMemo(() => ({
    package_id: pkgId, hotel_class: hotelClass, adults, single_rooms: singles, options: opts,
    child_ages: ages.split(",").map((s) => s.trim()).filter(Boolean).map(Number).filter((n) => !Number.isNaN(n)),
  }), [pkgId, hotelClass, adults, singles, opts, ages]);

  useEffect(() => {
    // staff preview: same breakdown as the public engine, but also for draft and private (custom trip) packages
    if (!pkg.data || opts === null) { setPreview(null); return; }
    const t = setTimeout(() => api("/v1/quotes/preview", { method: "POST", json: selection })
      .then(setPreview).catch((e) => setPreview({ error: e.message })), 300);
    return () => clearTimeout(t);
  }, [selection, pkg.data, opts]);

  function toggle(o: any) {
    setOpts((cur) => {
      const s = new Set(cur ?? []);
      if (o.group_key) { pkg.data.options.filter((x: any) => x.group_key === o.group_key).forEach((x: any) => s.delete(x.key)); s.add(o.key); }
      else s.has(o.key) ? s.delete(o.key) : s.add(o.key);
      return [...s];
    });
  }

  async function save() {
    const q = await lock.run((key) => api(`/v1/leads/${lead.id}/quotes`, { method: "POST", idempotencyKey: key, json: {
      selection, notes: notes || null, valid_days: valid,
      adjustment_paise: adj.amount ? rupeesToPaise(Number(adj.amount)) : 0, adjustment_label: adj.label || null } }),
      { success: (r: any) => `Quote ${r.number} saved — ${formatINR(r.total_paise)}`, keepLocked: true });
    if (q) { onCreated(q); onClose(); }
  }

  const adjPaise = adj.amount ? rupeesToPaise(Number(adj.amount)) : 0;
  return (
    <Dialog open onClose={() => !lock.pending && onClose()} title={`New quote for ${lead.customer.name}`} wide>
      <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
        <div className="space-y-4">
          <Field label="Package"><Select value={pkgId ?? ""} onChange={(e) => { setPkgId(e.target.value ? Number(e.target.value) : null); setOpts(null); }}>
            <option value="">Choose a package</option>{pkgs.data?.filter((p) => p.status !== "archived" || p.id === pkgId).map((p) => <option key={p.id} value={p.id}>{p.title} ({p.nights}N){p.visibility === "private" ? " · custom trip" : p.status !== "published" ? ` · ${p.status}` : ""}</option>)}</Select></Field>
          {pkg.isLoading && <Spinner />}
          {pkg.data && (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Field label="Hotel class"><Select value={hotelClass} onChange={(e) => setHotelClass(Number(e.target.value))}>{pkg.data.prices.map((p: any) => <option key={p.hotel_class} value={p.hotel_class}>{p.hotel_class}★</option>)}</Select></Field>
                <Field label="Adults"><Input type="number" min={1} value={adults} onChange={(e) => setAdults(Number(e.target.value))} /></Field>
                <Field label="Child ages" hint="comma separated"><Input value={ages} placeholder="8, 4" onChange={(e) => setAges(e.target.value)} /></Field>
                <Field label="Single rooms"><Input type="number" min={0} value={singles} onChange={(e) => setSingles(Number(e.target.value))} /></Field>
              </div>
              {pkg.data.options.length > 0 && (
                <div><p className="mb-2 text-[12px] font-bold text-muted">Options & upgrades</p>
                  <div className="grid gap-1.5 sm:grid-cols-2">{pkg.data.options.map((o: any) => (
                    <div key={o.key} className="rounded-[10px] border border-line px-3 py-2">
                      <Checkbox checked={(opts ?? []).includes(o.key)} onChange={() => toggle(o)}
                        label={<span>{o.label} <span className="text-muted">{o.default_selected ? "(included)" : formatINR(o.price_adult_paise, { sign: true })}{o.group_key ? " · choose one" : ""}</span></span>} />
                    </div>))}</div></div>
              )}
              <div className="grid gap-3 sm:grid-cols-[160px_1fr_120px]">
                <Field label="Adjustment ₹" hint="+ or −"><Input type="number" value={adj.amount} onChange={(e) => setAdj({ ...adj, amount: e.target.value })} /></Field>
                <Field label="Adjustment label"><Input value={adj.label} placeholder="Early-bird discount" onChange={(e) => setAdj({ ...adj, label: e.target.value })} /></Field>
                <Field label="Valid (days)"><Input type="number" min={1} max={90} value={valid} onChange={(e) => setValid(Number(e.target.value))} /></Field>
              </div>
              <Field label="Internal notes"><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
            </>
          )}
        </div>
        <aside className="rounded-[14px] bg-night p-5 text-ivory">
          <p className="text-[11px] font-bold uppercase tracking-widest text-gold2">Price</p>
          {preview?.error ? <p className="mt-3 text-[13px] text-red-300">{preview.error}</p> : preview ? (
            <>
              <ul className="mt-3 space-y-1.5 text-[12px]">{preview.lines.map((l: any, i: number) => <li key={i} className="flex justify-between gap-2"><span className="text-[#B9C2D3]">{l.label}{l.qty > 1 ? ` ×${l.qty}` : ""}</span><span>{formatINR(l.amount_paise)}</span></li>)}
                {adjPaise !== 0 && <li className="flex justify-between"><span className="text-[#B9C2D3]">{adj.label || "Adjustment"}</span><span>{formatINR(adjPaise)}</span></li>}
                {preview.tcs_paise > 0 && <li className="flex justify-between"><span className="text-[#B9C2D3]">TCS {preview.tcs_percent}%</span><span>≈ {formatINR(preview.tcs_paise)}</span></li>}</ul>
              <p className="mt-4 font-serif text-[34px] text-gold2">{formatINR(preview.total_paise + adjPaise)}</p>
              <p className="text-[11px] text-[#B9C2D3]">Final figure is recalculated by the server when saved.</p>
            </>
          ) : pkg.data ? <p className="mt-3 text-[13px] text-[#B9C2D3]">Working out the price…</p>
            : <p className="mt-3 text-[13px] text-[#B9C2D3]">Choose a package.</p>}
          <Button variant="gold" className="mt-5 w-full" disabled={!pkgId} loading={lock.pending} onClick={save}>{lock.pending ? "Saving…" : "Save quote"}</Button>
        </aside>
      </div>
    </Dialog>
  );
}
