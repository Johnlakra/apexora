"use client";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { paiseToRupees, rupeesToPaise } from "@apexora/shared";
import { api, qs } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import Guard from "@/components/Guard";
import ImageField, { previewUrl } from "@/components/ImageField";
import ListEditor from "@/components/packages/ListEditor";
import { Badge, Button, Checkbox, Dialog, Empty, ErrorBox, Field, Input, PageHeader, Pager, Select, Spinner, Table, Td, Textarea, Th } from "@/components/ui";

export type FieldDef = {
  key: string; label: string; type?: "text" | "textarea" | "number" | "money" | "select" | "checkbox" | "image" | "lines" | "rows" | "months" | "datetime";
  options?: { value: string | number; label: string }[]; hint?: string; full?: boolean; required?: boolean; default?: any;
};
export type ColDef = { key: string; label: string; render?: (row: any) => React.ReactNode };

/** Config-driven list + create/edit dialog for simple library tables (destinations, hotels, FAQs, ...). */
export default function ResourcePage({ title, subtitle, endpoint, module, fields, columns, toForm, fromForm, filter }: {
  title: string; subtitle?: string; endpoint: string; module: string; fields: FieldDef[]; columns: ColDef[];
  toForm?: (row: any) => any; fromForm?: (form: any) => any; filter?: { key: string; options: { value: string; label: string }[] };
}) {
  const qc = useQueryClient();
  const { ability } = useAuth();
  const [q, setQ] = useState(""); const [page, setPage] = useState(1); const [fv, setFv] = useState("");
  const [edit, setEdit] = useState<any | null>(null);
  const [busy, setBusy] = useState(false);
  const list = useQuery({ queryKey: [endpoint, q, page, fv], queryFn: () => api(`${endpoint}${qs({ q, page, page_size: 50, ...(filter && fv ? { filter: filter.key, filter_value: fv } : {}) })}`) });
  const blank = () => Object.fromEntries(fields.map((f) => [f.key, f.default ?? (f.type === "checkbox" ? false : f.type === "lines" || f.type === "rows" || f.type === "months" ? [] : f.type === "number" || f.type === "money" ? 0 : "")]));

  async function save() {
    setBusy(true);
    try {
      const data: any = fromForm ? fromForm({ ...edit }) : { ...edit };
      delete data.id;
      fields.forEach((f) => { if (data[f.key] === "" && f.type !== "text" && f.type !== "textarea") data[f.key] = null; });
      if (edit.id) await api(`${endpoint}/${edit.id}`, { method: "PUT", json: data }); else await api(endpoint, { method: "POST", json: data });
      toast.success("Saved"); setEdit(null); qc.invalidateQueries({ queryKey: [endpoint] });
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }
  async function remove(row: any) {
    if (!confirm("Delete this item? This cannot be undone.")) return;
    try { await api(`${endpoint}/${row.id}`, { method: "DELETE" }); toast.success("Deleted"); qc.invalidateQueries({ queryKey: [endpoint] }); }
    catch (e) { toast.error((e as Error).message); }
  }
  const set = (k: string, v: any) => setEdit((x: any) => ({ ...x, [k]: v }));

  return (
    <Guard module={module}>
      <PageHeader title={title} subtitle={subtitle} actions={ability.can("create", module) && <Button onClick={() => setEdit(blank())}><Plus className="h-4 w-4" />Add</Button>} />
      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-[240px] flex-1"><Search className="absolute left-3 top-3 h-4 w-4 text-muted" /><Input className="pl-9" placeholder="Search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>
        {filter && <Select className="w-48" value={fv} onChange={(e) => { setFv(e.target.value); setPage(1); }}><option value="">All</option>{filter.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select>}
      </div>
      {list.isLoading ? <Spinner /> : list.error ? <ErrorBox error={list.error} /> : !list.data.items.length ? <Empty title="Nothing here yet" /> : (
        <>
          <Table>
            <thead><tr>{columns.map((c) => <Th key={c.key}>{c.label}</Th>)}<Th className="w-24" /></tr></thead>
            <tbody>{list.data.items.map((r: any) => (
              <tr key={r.id} className="hover:bg-sand/40">
                {columns.map((c) => <Td key={c.key}>{c.render ? c.render(r) : typeof r[c.key] === "boolean" ? (r[c.key] ? <Badge tone="published">Yes</Badge> : <Badge>No</Badge>) : String(r[c.key] ?? "—")}</Td>)}
                <Td><div className="flex justify-end gap-1">
                  {ability.can("update", module) && <Button size="icon" variant="ghost" aria-label="Edit" onClick={() => setEdit(toForm ? toForm(r) : { ...r })}><Pencil className="h-4 w-4" /></Button>}
                  {ability.can("delete", module) && <Button size="icon" variant="ghost" aria-label="Delete" onClick={() => remove(r)}><Trash2 className="h-4 w-4 text-red-600" /></Button>}
                </div></Td>
              </tr>))}</tbody>
          </Table>
          <Pager page={list.data.page} pageSize={list.data.page_size} total={list.data.total} onPage={setPage} />
        </>
      )}
      <Dialog open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? `Edit ${title.toLowerCase()}` : `New ${title.toLowerCase()}`} wide>
        {edit && (
          <form className="grid gap-3 md:grid-cols-2" onSubmit={(e) => { e.preventDefault(); save(); }}>
            {fields.map((f) => <FieldInput key={f.key} f={f} value={edit[f.key]} onChange={(v) => set(f.key, v)} />)}
            <div className="flex justify-end gap-2 md:col-span-2"><Button type="button" variant="outline" onClick={() => setEdit(null)}>Cancel</Button><Button loading={busy}>Save</Button></div>
          </form>
        )}
      </Dialog>
    </Guard>
  );
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function FieldInput({ f, value, onChange }: { f: FieldDef; value: any; onChange: (v: any) => void }) {
  const cls = f.full || ["textarea", "lines", "rows", "months"].includes(f.type ?? "") ? "md:col-span-2" : "";
  switch (f.type) {
    case "textarea": return <Field label={f.label} hint={f.hint} className={cls}><Textarea rows={5} value={value ?? ""} onChange={(e) => onChange(e.target.value)} /></Field>;
    case "number": return <Field label={f.label} hint={f.hint} className={cls}><Input type="number" step="any" value={value ?? ""} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))} /></Field>;
    case "money": return <Field label={f.label} hint={f.hint} className={cls}><Input type="number" value={value == null ? "" : paiseToRupees(value)} onChange={(e) => onChange(rupeesToPaise(Number(e.target.value || 0)))} /></Field>;
    case "select": return <Field label={f.label} hint={f.hint} className={cls}><Select value={value ?? ""} required={f.required} onChange={(e) => onChange(e.target.value)}>{!f.required && <option value="">—</option>}{f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select></Field>;
    case "checkbox": return <div className={`flex items-end pb-2 ${cls}`}><Checkbox label={f.label} checked={!!value} onChange={onChange} /></div>;
    case "image": return <div className={cls}><ImageField label={f.label} value={value} onChange={onChange} /></div>;
    case "datetime": return <Field label={f.label} className={cls}><Input type="datetime-local" value={value ? String(value).slice(0, 16) : ""} onChange={(e) => onChange(e.target.value ? new Date(e.target.value).toISOString() : null)} /></Field>;
    case "lines": return <Field label={f.label} hint={f.hint ?? "one per line"} className={cls}><Textarea rows={6} value={(value ?? []).join("\n")} onChange={(e) => onChange(e.target.value.split("\n").filter((s) => s.trim()))} /></Field>;
    case "months": return (
      <div className={cls}><span className="mb-1 block text-[12px] font-bold text-muted">{f.label}</span>
        <div className="flex flex-wrap gap-1.5">{MONTHS.map((m, i) => { const on = (value ?? []).includes(i + 1);
          return <button type="button" key={m} onClick={() => onChange(on ? value.filter((x: number) => x !== i + 1) : [...(value ?? []), i + 1].sort((a, b) => a - b))}
            className={`rounded-full px-3 py-1 text-[12px] font-bold ${on ? "bg-navy text-ivory" : "bg-sand"}`}>{m}</button>; })}</div></div>);
    case "rows": return (
      <div className={cls}><span className="mb-1 block text-[12px] font-bold text-muted">{f.label}</span>
        <ListEditor items={value ?? []} onChange={onChange} blank={(): any => ({ label: "", value: "" })} addLabel="Add row"
          render={(r: any, up) => <div className="grid gap-2 sm:grid-cols-2"><Input placeholder="Label" value={r.label} onChange={(e) => up({ label: e.target.value })} /><Input placeholder="Value" value={r.value} onChange={(e) => up({ value: e.target.value })} /></div>} /></div>);
    default: return <Field label={f.label} hint={f.hint} className={cls}><Input required={f.required} value={value ?? ""} onChange={(e) => onChange(e.target.value)} /></Field>;
  }
}

export const thumb = (key: string) => (r: any) => r[key] ? <img src={previewUrl(r[key])} alt="" className="h-9 w-12 rounded object-cover" /> : "—";
