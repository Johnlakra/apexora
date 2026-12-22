"use client";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, ChevronDown, MessageCircle, PenLine, Plus, Search, Trash2 } from "lucide-react";
import { formatINR } from "@apexora/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useSubmitLock } from "@/lib/useSubmitLock";
import type { Page, SupplierOut, SupplierQuoteOut } from "@/lib/types";
import { Badge, Button, Card, Checkbox, Chip, ConfirmDialog, Dialog, Empty, Field, Input, Select, Textarea } from "@/components/ui";
import { amountToMinor, CURRENCIES, fmtMoney, minorToAmount, SERVICE_PRESETS, SQ_STATUS, SUPPLIER_TYPES, supplierTypeLabel, waLink } from "./suppliers";

/** The WhatsApp text sent to a supplier when asking for a rate. */
export function rateRequestText(lead: any, service: string, supplier: { name: string; contact_name?: string | null }, sender?: string, note?: string | null) {
  const trip = lead.package_title ?? lead.destination_name ?? "a trip";
  const when = lead.travel_date ?? lead.travel_month;
  const pax = `${lead.adults} adult${lead.adults === 1 ? "" : "s"}${lead.children ? `, ${lead.children} child${lead.children === 1 ? "" : "ren"}${lead.child_ages?.length ? ` (ages ${lead.child_ages.join(", ")})` : ""}` : ""}`;
  return [
    `Hi ${supplier.contact_name || supplier.name}, this is ${sender ? `${sender} from ` : ""}Apexora Holidays.`,
    `Please share your best rate for *${service}*:`,
    `• ${trip}`, ...(when ? [`• Travel: ${when}`] : []), `• ${pax}`, ...(note?.trim() ? [`• Note: ${note.trim()}`] : []),
    `Ref: ${lead.code}. Thank you!`,
  ].join("\n");
}

/** R30 on lead detail: ask several suppliers for a rate in one go, record what they quote, choose one. */
export default function SupplierRatesPanel({ lead, quotes }: { lead: any; quotes?: any[] }) {
  const { ability } = useAuth();
  const [ask, setAsk] = useState(false);
  const [record, setRecord] = useState<SupplierQuoteOut | null>(null);
  const [del, setDel] = useState<SupplierQuoteOut | null>(null);
  const [open, setOpen] = useState(false);
  const [choosing, setChoosing] = useState<number | null>(null);
  const qc = useQueryClient();
  const key = ["supplier-quotes", String(lead.id)];
  const sq = useQuery({ queryKey: key, queryFn: () => api<SupplierQuoteOut[]>(`/v1/leads/${lead.id}/supplier-quotes`) });
  const choose = useSubmitLock();
  const groups = useMemo(() => {
    const m = new Map<string, SupplierQuoteOut[]>();
    (sq.data ?? []).forEach((r) => m.set(r.service, [...(m.get(r.service) ?? []), r]));
    return [...m.entries()];
  }, [sq.data]);
  const refresh = () => { qc.invalidateQueries({ queryKey: key }); qc.invalidateQueries({ queryKey: ["lead-quotes", String(lead.id)] }); };
  const canUpdate = ability.can("update", "suppliers");

  const select = (r: SupplierQuoteOut) => { setChoosing(r.id); return choose.run(() => api<SupplierQuoteOut[]>(`/v1/supplier-quotes/${r.id}/select`, { method: "POST" }),
    { success: `${r.supplier.name} chosen for ${r.service}` }).then((rows) => { setChoosing(null); if (rows) { qc.setQueryData(key, rows); refresh(); } }); };
  const rowsAll = sq.data ?? [];
  const chosen = rowsAll.filter((r) => r.status === "selected");
  const chosenCost = chosen.reduce((a, r) => a + (r.cost_inr_paise ?? 0), 0);
  const summary = rowsAll.length ? `${rowsAll.length} asked · ${chosen.length} chosen${chosen.length ? ` · cost ${formatINR(chosenCost)}` : ""}` : "No rates asked yet";
  const remove = async () => {
    try { await api(`/v1/supplier-quotes/${del!.id}`, { method: "DELETE" }); toast.success("Removed"); setDel(null); refresh(); }
    catch (e) { toast.error((e as Error).message); }
  };

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2">
        <button className="flex min-w-0 flex-1 items-center gap-2 text-left [@media(pointer:coarse)]:min-h-11" aria-expanded={open} onClick={() => setOpen(!open)}>
          <ChevronDown className={`h-5 w-5 shrink-0 transition ${open ? "rotate-180" : ""}`} />
          <span><span className="text-[20px] text-navy">Supplier rates</span><span className="block text-[12px] text-muted">{sq.isLoading ? "Loading…" : summary}</span></span>
        </button>
        {ability.can("create", "suppliers") && <Button size="sm" onClick={() => { setOpen(true); setAsk(true); }}><Plus className="h-4 w-4" />Ask for rates</Button>}
      </div>
      {open && <div className="mt-4">
      {chosen.length > 0 && <p className="mb-3 rounded-[10px] bg-green-50 p-3 text-[13px] text-green-900">Chosen so far: <b>{formatINR(chosenCost)}</b> cost.{" "}
        {quotes?.length ? "Your margin is shown under each quote." : "Make a quote to see your margin."}</p>}
      {sq.isLoading ? <p className="text-[13px] text-muted">Loading…</p> : sq.error ? <p className="text-[13px] text-red-700">{(sq.error as Error).message}</p> : !groups.length ? (
        <p className="text-[13px] text-muted">No rates asked yet. Tap <b>Ask for rates</b> to WhatsApp your DMCs and hotels for this trip, then note what each one quotes.</p>
      ) : (
        <div className="space-y-4">{groups.map(([service, rows]) => (
          <div key={service}>
            <p className="mb-1 text-[11px] font-bold uppercase tracking-wider text-muted">{service}</p>
            <ul className="divide-y divide-line rounded-[12px] border border-line">{rows.map((r) => {
              const st = SQ_STATUS[r.status] ?? { label: r.status, cls: "" };
              return (
                <li key={r.id} className={`flex flex-wrap items-center gap-2 p-2.5 text-[13px] ${r.status === "selected" ? "bg-green-50/50" : ""}`}>
                  <div className="min-w-[140px] flex-1">
                    <p className="font-bold">{r.supplier.name} <Badge className={`ml-1 ${st.cls}`}>{st.label}</Badge></p>
                    <p className="text-[12px] text-muted">{r.amount_minor != null ? <>{fmtMoney(r.amount_minor, r.currency)}{r.currency !== "INR" && r.cost_inr_paise != null ? ` ≈ ${formatINR(r.cost_inr_paise)}` : ""}</> : "No rate yet"}
                      {r.valid_until ? ` · valid till ${r.valid_until}` : ""}{r.notes ? ` · ${r.notes}` : ""}</p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {(r.supplier.whatsapp || r.supplier.phone) && <a href={waLink(r.supplier.whatsapp || r.supplier.phone, rateRequestText(lead, r.service, r.supplier))} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${r.supplier.name}`}><Button size="icon" variant="ghost"><MessageCircle className="h-4 w-4 text-green-700" /></Button></a>}
                    {canUpdate && <Button size="sm" variant="outline" onClick={() => setRecord(r)}><PenLine className="h-4 w-4" />{r.amount_minor != null ? "Edit rate" : "Note rate"}</Button>}
                    {canUpdate && r.amount_minor != null && r.status !== "selected" && <Button size="sm" variant="gold" loading={choosing === r.id} disabled={choose.pending} onClick={() => select(r)}><Check className="h-4 w-4" />Choose this one</Button>}
                    {ability.can("delete", "suppliers") && <Button size="icon" variant="ghost" aria-label={`Remove ${r.supplier.name}`} onClick={() => setDel(r)}><Trash2 className="h-4 w-4 text-red-600" /></Button>}
                  </div>
                </li>
              );
            })}</ul>
          </div>
        ))}</div>
      )}
      </div>}
      {ask && <AskRatesDialog lead={lead} onClose={() => setAsk(false)} onDone={refresh} />}
      {record && <RecordRateDialog row={record} onClose={() => setRecord(null)} onDone={refresh} />}
      <ConfirmDialog open={!!del} title="Remove this rate request?" onClose={() => setDel(null)} onConfirm={remove} confirmLabel="Remove">
        {del?.supplier.name} — {del?.service}
      </ConfirmDialog>
    </Card>
  );
}

/** Inline "Add supplier" so asking for rates never means leaving the lead page. */
function QuickAddSupplier({ destination, onAdded }: { destination?: string | null; onAdded: (s: SupplierOut) => void }) {
  const { ability } = useAuth();
  const lock = useSubmitLock();
  const [open, setOpen] = useState(false);
  const [v, setV] = useState({ name: "", type: "dmc", whatsapp: "" });
  if (!ability.can("create", "suppliers")) return null;
  if (!open) return <Button type="button" size="sm" variant="link" onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Add a new supplier</Button>;
  const add = async () => {
    if (!v.name.trim()) return;
    const s = await lock.run((key) => api<SupplierOut>("/v1/suppliers", { method: "POST", idempotencyKey: key, json: {
      name: v.name.trim(), type: v.type, whatsapp: v.whatsapp || null, phone: v.whatsapp || null, destinations: destination ? [destination] : [], is_active: true } }), { success: "Supplier added" });
    if (s) { onAdded(s); setV({ name: "", type: "dmc", whatsapp: "" }); setOpen(false); }
  };
  return (
    <div className="grid gap-2 rounded-[12px] border border-line bg-sand/40 p-3 sm:grid-cols-[1.4fr_1fr_1fr_auto] sm:items-end">
      <Field label="Supplier name" required><Input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
      <Field label="Type"><Select value={v.type} onChange={(e) => setV({ ...v, type: e.target.value })}>{SUPPLIER_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</Select></Field>
      <Field label="WhatsApp"><Input type="tel" inputMode="tel" placeholder="+91…" value={v.whatsapp} onChange={(e) => setV({ ...v, whatsapp: e.target.value })} /></Field>
      <div className="flex gap-1"><Button type="button" size="sm" loading={lock.pending} disabled={!v.name.trim()} onClick={add}>Add</Button><Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button></div>
    </div>
  );
}

function AskRatesDialog({ lead, onClose, onDone }: { lead: any; onClose: () => void; onDone: () => void }) {
  const { session } = useAuth();
  const qc = useQueryClient();
  const lock = useSubmitLock();
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<number[]>([]);
  const [service, setService] = useState("Land package");
  const [notes, setNotes] = useState("");
  const [sent, setSent] = useState<SupplierOut[] | null>(null);
  const list = useQuery({ queryKey: ["/v1/suppliers", "active"], queryFn: () => api<Page<SupplierOut>>("/v1/suppliers?page_size=500&is_active=true") });
  const dest = (lead.destination_name ?? "").toLowerCase();
  const suppliers = useMemo(() => {
    const rows = (list.data?.items ?? []).filter((s) => !q || `${s.name} ${s.contact_name ?? ""} ${(s.destinations ?? []).join(" ")}`.toLowerCase().includes(q.toLowerCase()));
    const covers = (s: SupplierOut) => !!dest && (s.destinations ?? []).some((d) => d.toLowerCase() === dest);
    return [...rows].sort((a, b) => Number(covers(b)) - Number(covers(a)) || a.name.localeCompare(b.name));
  }, [list.data, q, dest]);
  const sender = session?.user.name.split(" ")[0];

  async function submit() {
    if (!picked.length || !service.trim()) return;
    const chosen = (list.data?.items ?? []).filter((s) => picked.includes(s.id));
    const r = await lock.run(async (key) => {
      const res = await Promise.allSettled(chosen.map((s) => api(`/v1/leads/${lead.id}/supplier-quotes`, {
        method: "POST", idempotencyKey: `${key}-${s.id}`,
        json: { supplier_id: s.id, service: service.trim(), status: "requested", currency: "INR", fx_rate: 1, notes: notes || null, requested_at: new Date().toISOString() } })));
      const failed = res.filter((x) => x.status === "rejected") as PromiseRejectedResult[];
      if (failed.length === chosen.length) throw failed[0].reason;
      if (failed.length) toast.error(`${failed.length} could not be saved: ${(failed[0].reason as Error).message}`);
      return chosen.filter((_, i) => res[i].status === "fulfilled");
    });
    if (r) { toast.success(`Asked ${r.length} supplier${r.length === 1 ? "" : "s"} — now send them the message`); setSent(r); onDone(); }
  }

  return (
    <Dialog open onClose={() => !lock.pending && onClose()} title={sent ? "Send the WhatsApp messages" : "Ask suppliers for rates"} wide>
      {sent ? (
        <div className="space-y-3">
          <p className="text-[13px] text-muted">Tap each one — WhatsApp opens with the message ready. When they reply, come back and tap <b>Note rate</b>.</p>
          <ul className="divide-y divide-line rounded-[12px] border border-line">{sent.map((s) => {
            const phone = s.whatsapp || s.phone;
            const text = rateRequestText(lead, service.trim(), s, sender, notes);
            return (
              <li key={s.id} className="flex flex-wrap items-center gap-2 p-3">
                <p className="min-w-[140px] flex-1 font-bold">{s.name}<span className="block text-[12px] font-normal text-muted">{phone ?? "No phone saved"}</span></p>
                {phone ? <a href={waLink(phone, text)} target="_blank" rel="noreferrer"><Button size="sm" variant="gold"><MessageCircle className="h-4 w-4" />Send on WhatsApp</Button></a>
                  : <Button size="sm" variant="outline" onClick={() => navigator.clipboard.writeText(text).then(() => toast.success("Message copied"))}>Copy message</Button>}
              </li>
            );
          })}</ul>
          <div className="flex justify-end"><Button onClick={onClose}>Done</Button></div>
        </div>
      ) : (
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <div>
            <span className="mb-1 block text-[12px] font-bold text-muted">What do you need a rate for?</span>
            <div className="mb-2 flex flex-wrap gap-1.5">{SERVICE_PRESETS.map((s) => <Chip key={s} on={service === s} onClick={() => setService(s)}>{s}</Chip>)}</div>
            <Input value={service} onChange={(e) => setService(e.target.value)} aria-label="Service" placeholder="e.g. 4★ hotels in Ubud, 3 nights" required />
          </div>
          <div>
            <span className="mb-1 block text-[12px] font-bold text-muted">Which suppliers? <span className="font-normal">({picked.length} picked{dest ? ` · ones covering ${lead.destination_name} are on top` : ""})</span></span>
            <div className="relative mb-2"><Search className="absolute left-3 top-3 h-4 w-4 text-muted" /><Input className="pl-9" aria-label="Search suppliers" placeholder="Search suppliers" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            {list.isLoading ? <p className="text-[13px] text-muted">Loading suppliers…</p> : !suppliers.length ? (
              <Empty title={q ? "No supplier matches" : "No suppliers yet"}>Add one below — it&apos;s saved to your Suppliers list.</Empty>
            ) : (
              <ul className="max-h-64 divide-y divide-line overflow-y-auto rounded-[12px] border border-line">{suppliers.map((s) => (
                <li key={s.id} className="px-3 py-2">
                  <Checkbox checked={picked.includes(s.id)} onChange={(v) => setPicked((p) => (v ? [...p, s.id] : p.filter((x) => x !== s.id)))}
                    label={<span><b>{s.name}</b> <span className="text-[12px] text-muted">{supplierTypeLabel(s.type)}{s.destinations?.length ? ` · ${s.destinations.join(", ")}` : ""}{!(s.whatsapp || s.phone) ? " · no phone" : ""}</span></span>} />
                </li>))}</ul>
            )}
          </div>
          <QuickAddSupplier destination={lead.destination_name} onAdded={(s) => { qc.invalidateQueries({ queryKey: ["/v1/suppliers"] }); setPicked((p) => [...p, s.id]); }} />
          <Field label="Note for the suppliers (optional — added to the WhatsApp message)"><Textarea className="min-h-[60px]" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. customer wants pool villa" /></Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={lock.pending} onClick={onClose}>Cancel</Button>
            <Button loading={lock.pending} disabled={!picked.length || !service.trim()}>Ask {picked.length || ""} supplier{picked.length === 1 ? "" : "s"}</Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

function RecordRateDialog({ row, onClose, onDone }: { row: SupplierQuoteOut; onClose: () => void; onDone: () => void }) {
  const lock = useSubmitLock();
  const [v, setV] = useState({ amount: minorToAmount(row.amount_minor), currency: row.currency || "INR", fx: String(row.fx_rate ?? 1), valid: row.valid_until ?? "", notes: row.notes ?? "" });
  const minor = amountToMinor(v.amount);
  const inr = minor == null ? null : v.currency === "INR" ? minor : Math.round(minor * (Number(v.fx) || 0));
  const save = async () => {
    const r = await lock.run(() => api(`/v1/supplier-quotes/${row.id}`, { method: "PATCH", json: {
      amount_minor: minor, currency: v.currency, fx_rate: v.currency === "INR" ? 1 : Number(v.fx) || 1, valid_until: v.valid || null, notes: v.notes || null,
      ...(row.status === "requested" && minor != null ? { status: "received", received_at: new Date().toISOString() } : {}) } }), { success: "Rate saved" });
    if (r !== undefined) { onDone(); onClose(); }
  };
  return (
    <Dialog open dirty={v.amount !== minorToAmount(row.amount_minor) || v.notes !== (row.notes ?? "")} onClose={() => !lock.pending && onClose()} title={`${row.supplier.name} — ${row.service}`}>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <Field label="Their price (total)"><Input type="number" min={0} step="0.01" inputMode="decimal" required value={v.amount} onChange={(e) => setV({ ...v, amount: e.target.value })} /></Field>
        <Field label="Currency"><Select value={v.currency} onChange={(e) => setV({ ...v, currency: e.target.value })}>{[...new Set([v.currency, ...CURRENCIES])].map((c) => <option key={c}>{c}</option>)}</Select></Field>
        {v.currency !== "INR" && <Field label={`₹ for 1 ${v.currency}`} hint="(exchange rate)"><Input type="number" min={0} step="0.0001" inputMode="decimal" required value={v.fx} onChange={(e) => setV({ ...v, fx: e.target.value })} /></Field>}
        <Field label="Valid until" hint="(optional)"><Input type="date" value={v.valid} onChange={(e) => setV({ ...v, valid: e.target.value })} /></Field>
        <Field label="Notes" className="sm:col-span-2"><Input value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} placeholder="e.g. includes breakfast, excludes ferry" /></Field>
        <p className="rounded-[10px] bg-sand/60 p-3 text-[13px] sm:col-span-2">Your cost in rupees: <b>{inr == null ? "—" : formatINR(inr)}</b></p>
        <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" variant="outline" disabled={lock.pending} onClick={onClose}>Cancel</Button><Button loading={lock.pending}>Save rate</Button></div>
      </form>
    </Dialog>
  );
}
