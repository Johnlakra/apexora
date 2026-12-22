"use client";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Pencil, Plus, Search, Star, Trash2 } from "lucide-react";
import { paiseToRupees, rupeesToPaise } from "@apexora/shared";
import { api, qs } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useSubmitLock } from "@/lib/useSubmitLock";
import Guard from "@/components/Guard";
import ImageField, { previewUrl } from "@/components/ImageField";
import MultiImageField from "@/components/MultiImageField";
import ListEditor from "@/components/packages/ListEditor";
import { Badge, Button, Checkbox, ChipsInput, ConfirmDialog, Dialog, Empty, ErrorBox, Field, FieldError, Input, PageHeader, Pager, Select, SkeletonRows, Table, Td, Textarea, Th, isBlank, useRequiredFields, type RequiredRule } from "@/components/ui";

export type FieldDef = {
  key: string; label: string;
  type?: "text" | "textarea" | "number" | "money" | "select" | "checkbox" | "image" | "images" | "stars" | "month" | "chips" | "lines" | "rows" | "months" | "datetime" | "email" | "tel";
  options?: { value: string | number; label: string }[]; hint?: string; full?: boolean; required?: boolean; default?: any; placeholder?: string;
  /** media tag for image uploads */ tag?: string;
};
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Required fields (from the field config) + email format — the form uses noValidate so these show inline instead of browser bubbles. */
function formRules(fields: FieldDef[], form: Record<string, any>): RequiredRule[] {
  return fields.flatMap((f): RequiredRule[] => {
    const v = form[f.key];
    if (f.required) return [{ key: f.key, ok: !isBlank(v) && !(f.type === "stars" && !v), message: f.type === "select" ? "Please choose one" : "Please fill this in" }];
    if (f.type === "email" && typeof v === "string" && v.trim()) return [{ key: f.key, ok: EMAIL_RE.test(v.trim()), message: "This doesn't look like an email address" }];
    return [];
  });
}

export type ColDef = { key: string; label: string; render?: (row: any) => React.ReactNode; className?: string };

/** Config-driven list + create/edit dialog for simple library tables (destinations, hotels, FAQs, testimonials, suppliers...). */
export default function ResourcePage({ title, singular, subtitle, endpoint, module, fields, columns, toForm, fromForm, filter, params, top, actions, rowActions, emptyText, pageSize = 50 }: {
  title: string; singular?: string; subtitle?: string; endpoint: string; module: string; fields: FieldDef[]; columns: ColDef[];
  toForm?: (row: any) => any; fromForm?: (form: any) => any;
  /** server filter (`?filter=key&filter_value=`) */ filter?: { key: string; label?: string; options: { value: string; label: string }[] };
  /** filters sent as their own query params (`?type=dmc&destination=Bali`) for endpoints with typed list filters */ params?: { param: string; label: string; options: { value: string; label: string }[] }[];
  top?: React.ReactNode; actions?: React.ReactNode; rowActions?: (row: any) => React.ReactNode; emptyText?: React.ReactNode; pageSize?: number;
}) {
  const qc = useQueryClient();
  const { ability } = useAuth();
  const noun = (singular ?? title).toLowerCase();
  const [q, setQ] = useState(""); const [page, setPage] = useState(1); const [fv, setFv] = useState(""); const [pv, setPv] = useState<Record<string, string>>({});
  const [edit, setEdit] = useState<any | null>(null);
  const [del, setDel] = useState<any | null>(null);
  const [dirty, setDirty] = useState(false);
  const [uploads, setUploads] = useState(0);
  const lock = useSubmitLock();
  const req = useRequiredFields();
  const list = useQuery({ queryKey: [endpoint, q, page, fv, pv], queryFn: () => api(`${endpoint}${qs({ q, page, page_size: pageSize, ...pv, ...(filter && fv ? { filter: filter.key, filter_value: fv } : {}) })}`) });
  const lv = Object.values(pv).some(Boolean);
  const blank = () => Object.fromEntries(fields.map((f) => [f.key, f.default ?? (f.type === "checkbox" ? false : ["lines", "rows", "months", "images", "chips"].includes(f.type ?? "") ? [] : f.type === "number" || f.type === "money" ? 0 : "")]));
  const open = (row: any) => { lock.resetKey(); req.reset(); setDirty(false); setUploads(0); setEdit(row); };
  const close = () => { setEdit(null); setDirty(false); setUploads(0); };
  const onBusy = (b: boolean) => setUploads((n) => Math.max(0, n + (b ? 1 : -1)));
  const rows: any[] = list.data?.items ?? [];

  async function save() {
    if (!req.check(formRules(fields, edit))) return;
    const data: any = fromForm ? fromForm({ ...edit }) : { ...edit };
    const id = edit.id;
    delete data.id;
    fields.forEach((f) => { if (data[f.key] === "" && !["text", "textarea", undefined].includes(f.type)) data[f.key] = null; });
    const r = await lock.run((key) => id ? api(`${endpoint}/${id}`, { method: "PUT", json: data }) : api(endpoint, { method: "POST", json: data, idempotencyKey: key }),
      { success: id ? "Changes saved" : `${singular ?? "Item"} added` });
    if (r !== undefined) { close(); qc.invalidateQueries({ queryKey: [endpoint] }); }
  }
  async function remove() {
    try { await api(`${endpoint}/${del.id}`, { method: "DELETE" }); toast.success("Deleted"); setDel(null); qc.invalidateQueries({ queryKey: [endpoint] }); }
    catch (e) { toast.error((e as Error).message); }
  }
  // null-safe: a late callback (e.g. an upload finishing after the dialog closed) must never re-open it as a new item
  const set = (k: string, v: any) => {
    setEdit((x: any) => (x ? { ...x, [k]: v } : x)); setDirty(true);
    if (req.errors[k]) { const f = fields.find((x) => x.key === k); if (f && formRules([f], { [k]: v }).every((r) => r.ok)) req.touch(k, true); }
  };
  const canCreate = ability.can("create", module);

  return (
    <Guard module={module}>
      <PageHeader title={title} subtitle={subtitle} actions={<>{actions}{canCreate && <Button onClick={() => open(blank())}><Plus className="h-4 w-4" />Add {noun}</Button>}</>} />
      {top}
      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-[200px] flex-1"><Search className="absolute left-3 top-3 h-4 w-4 text-muted" /><Input className="pl-9" aria-label="Search" placeholder="Search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>
        {filter && <Select className="w-full sm:w-48" aria-label={filter.label ?? "Filter"} value={fv} onChange={(e) => { setFv(e.target.value); setPage(1); }}><option value="">{filter.label ? `All — ${filter.label.toLowerCase()}` : "All"}</option>{filter.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select>}
        {params?.map((p) => <Select key={p.param} className="w-full sm:w-48" aria-label={p.label} value={pv[p.param] ?? ""} onChange={(e) => { setPv({ ...pv, [p.param]: e.target.value }); setPage(1); }}>
          <option value="">{`Any ${p.label.toLowerCase()}`}</option>{p.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select>)}
      </div>
      {list.isLoading ? <SkeletonRows /> : list.error ? <ErrorBox error={list.error} /> : !rows.length ? (
        <Empty title={q || fv || lv ? "Nothing matches" : `No ${title.toLowerCase()} yet`}>
          {q || fv || lv ? "Try a different search or clear the filters." : <>{emptyText}{canCreate && <div className="mt-3"><Button onClick={() => open(blank())}><Plus className="h-4 w-4" />Add {noun}</Button></div>}</>}
        </Empty>
      ) : (
        <>
          <Table>
            <thead><tr>{columns.map((c) => <Th key={c.key} className={c.className}>{c.label}</Th>)}<Th className="w-24" /></tr></thead>
            <tbody>{rows.map((r: any) => (
              <tr key={r.id} className="hover:bg-sand/40">
                {columns.map((c) => <Td key={c.key} className={c.className}>{c.render ? c.render(r) : typeof r[c.key] === "boolean" ? (r[c.key] ? <Badge tone="published">Yes</Badge> : <Badge>No</Badge>) : String(r[c.key] ?? "—")}</Td>)}
                <Td><div className="flex justify-end gap-1">
                  {rowActions?.(r)}
                  {ability.can("update", module) && <Button size="icon" variant="ghost" aria-label={`Edit ${r.name ?? r.title ?? ""}`} onClick={() => open(toForm ? toForm(r) : { ...r })}><Pencil className="h-4 w-4" /></Button>}
                  {ability.can("delete", module) && <Button size="icon" variant="ghost" aria-label={`Delete ${r.name ?? r.title ?? ""}`} onClick={() => setDel(r)}><Trash2 className="h-4 w-4 text-red-600" /></Button>}
                </div></Td>
              </tr>))}</tbody>
          </Table>
          <Pager page={list.data.page} pageSize={list.data.page_size} total={list.data.total} onPage={setPage} />
        </>
      )}
      <Dialog open={!!edit} dirty={dirty} onClose={() => !lock.pending && close()} title={edit?.id ? `Edit ${noun}` : `New ${noun}`} wide>
        {edit && (
          <form noValidate className="grid gap-3 md:grid-cols-2" onSubmit={(e) => { e.preventDefault(); save(); }}>
            {fields.map((f) => <FieldInput key={f.key} f={f} value={edit[f.key]} onChange={(v) => set(f.key, v)} onBusy={onBusy} error={req.errors[f.key]} inputRef={req.reg(f.key)} />)}
            <div className="sticky bottom-0 -mx-1 flex justify-end gap-2 bg-white px-1 pt-2 md:col-span-2">
              <Button type="button" variant="outline" disabled={lock.pending} onClick={close}>Cancel</Button>
              <Button loading={lock.pending} disabled={uploads > 0}>{uploads > 0 ? "Wait — photos uploading…" : lock.pending ? "Saving…" : `Save ${noun}`}</Button>
            </div>
          </form>
        )}
      </Dialog>
      <ConfirmDialog open={!!del} title={`Delete this ${noun}?`} onClose={() => setDel(null)} onConfirm={remove}>
        <b>{del?.name ?? del?.title ?? ""}</b> will be removed for good. This can&apos;t be undone.
      </ConfirmDialog>
    </Guard>
  );
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function StarInput({ value, onChange, label = "Rating" }: { value: number; onChange: (v: number) => void; label?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => onChange(n)} className="rounded p-0.5">
          <Star className={`h-7 w-7 ${n <= value ? "fill-gold text-gold" : "text-line"}`} />
        </button>
      ))}
    </div>
  );
}

type FieldInputProps = { f: FieldDef; value: any; onChange: (v: any) => void; onBusy: (b: boolean) => void; error?: string; inputRef?: (el: HTMLElement | null) => void };
/** Label row for controls that can't sit inside a <label> (chips, stars, lists). */
const PlainLabel = ({ f }: { f: FieldDef }) => (
  <span className="mb-1 block text-[12px] font-bold text-muted">{f.label}{f.required && <span className="ml-0.5 text-red-700" aria-hidden>*</span>}{f.hint && <span className="ml-1 font-normal text-muted/70">{f.hint}</span>}</span>
);

function FieldInput({ f, value, onChange, onBusy, error, inputRef }: FieldInputProps) {
  const cls = f.full || ["textarea", "lines", "rows", "months", "images"].includes(f.type ?? "") ? "md:col-span-2" : "";
  const field = { label: f.label, hint: f.hint, required: f.required, className: cls, error };
  const aria = { "aria-required": f.required || undefined, "aria-invalid": error ? true : undefined };
  /** Non-<Field> controls: wrapper gets the focus ref, error goes underneath. */
  const wrap = (children: React.ReactNode, className = cls) => <div ref={inputRef} className={className}>{children}<FieldError error={error} /></div>;
  switch (f.type) {
    case "textarea": return <Field {...field}><Textarea ref={inputRef} {...aria} rows={5} placeholder={f.placeholder} value={value ?? ""} onChange={(e) => onChange(e.target.value)} /></Field>;
    case "number": return <Field {...field}><Input ref={inputRef} {...aria} type="number" step="any" value={value ?? ""} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))} /></Field>;
    case "money": return <Field {...field}><Input ref={inputRef} {...aria} type="number" value={value == null ? "" : paiseToRupees(value)} onChange={(e) => onChange(rupeesToPaise(Number(e.target.value || 0)))} /></Field>;
    case "select": return <Field {...field}><Select ref={inputRef} {...aria} value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
      {!f.required ? <option value="">{f.placeholder ?? "—"}</option> : (value ?? "") === "" && <option value="" disabled>{f.placeholder ?? "Choose…"}</option>}
      {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select></Field>;
    case "checkbox": return wrap(<Checkbox label={f.label} checked={!!value} onChange={onChange} />, `flex flex-col justify-end pb-2 ${cls}`);
    case "image": return wrap(<ImageField label={f.label} hint={f.hint} tag={f.tag} value={value} onChange={onChange} onBusyChange={onBusy} />);
    case "images": return wrap(<MultiImageField label={f.label} hint={f.hint} tag={f.tag} value={value ?? []} onChange={onChange} onBusyChange={onBusy} />);
    case "stars": return wrap(<><PlainLabel f={{ ...f, hint: undefined }} /><StarInput label={f.label} value={Number(value) || 0} onChange={onChange} /></>);
    case "month": return <Field {...field}><Input ref={inputRef} {...aria} type="month" value={value ?? ""} onChange={(e) => onChange(e.target.value)} /></Field>;
    case "chips": return wrap(<><PlainLabel f={f} /><ChipsInput label={f.label} placeholder={f.placeholder} value={value ?? []} onChange={onChange} /></>);
    case "datetime": return <Field {...field} hint={undefined}><Input ref={inputRef} {...aria} type="datetime-local" value={value ? String(value).slice(0, 16) : ""} onChange={(e) => onChange(e.target.value ? new Date(e.target.value).toISOString() : null)} /></Field>;
    case "lines": return <Field {...field} hint={f.hint ?? "one per line"}><Textarea ref={inputRef} {...aria} rows={6} value={(value ?? []).join("\n")} onChange={(e) => onChange(e.target.value.split("\n").filter((s) => s.trim()))} /></Field>;
    case "months": return wrap(<><PlainLabel f={{ ...f, hint: undefined }} />
      <div className="flex flex-wrap gap-1.5">{MONTHS.map((m, i) => { const on = (value ?? []).includes(i + 1);
        return <button type="button" key={m} aria-pressed={on} onClick={() => onChange(on ? value.filter((x: number) => x !== i + 1) : [...(value ?? []), i + 1].sort((a, b) => a - b))}
          className={`rounded-full px-3 py-1 text-[12px] font-bold ${on ? "bg-navy text-ivory" : "bg-sand"}`}>{m}</button>; })}</div></>);
    case "rows": return wrap(<><PlainLabel f={{ ...f, hint: undefined }} />
      <ListEditor items={value ?? []} onChange={onChange} blank={(): any => ({ label: "", value: "" })} addLabel="Add row"
        render={(r: any, up) => <div className="grid gap-2 sm:grid-cols-2"><Input placeholder="Label" value={r.label} onChange={(e) => up({ label: e.target.value })} /><Input placeholder="Value" value={r.value} onChange={(e) => up({ value: e.target.value })} /></div>} /></>);
    default: return <Field {...field}><Input ref={inputRef} {...aria} type={f.type === "email" ? "email" : f.type === "tel" ? "tel" : "text"} placeholder={f.placeholder} value={value ?? ""} onChange={(e) => onChange(e.target.value)} /></Field>;
  }
}

export const thumb = (key: string) => (r: any) => r[key] ? <img src={previewUrl(r[key], 120)} alt="" className="h-9 w-12 rounded object-cover" /> : "—";
