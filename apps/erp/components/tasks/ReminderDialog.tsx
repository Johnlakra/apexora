"use client";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { api, qs } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useSubmitLock } from "@/lib/useSubmitLock";
import type { TaskOut } from "@/lib/types";
import { Button, Chip, Dialog, Field, FieldError, Input, useRequiredFields } from "@/components/ui";

export type LeadRef = { id: number; label: string };
type Preset = { key: string; label: string; at: () => Date };

const at = (daysAhead: number, h: number, m = 0) => { const d = new Date(); d.setDate(d.getDate() + daysAhead); d.setHours(h, m, 0, 0); return d; };
/** Natural presets; "This evening" disappears once it's nearly evening. */
export function reminderPresets(now = new Date()): Preset[] {
  return [
    { key: "1h", label: "In 1 hour", at: () => new Date(Date.now() + 60 * 60 * 1000) },
    ...(now.getHours() * 60 + now.getMinutes() < 17 * 60 + 30 ? [{ key: "eve", label: "This evening 6 pm", at: () => at(0, 18) }] : []),
    { key: "tom", label: "Tomorrow 10 am", at: () => at(1, 10) },
  ];
}
const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
export const whenLabel = (iso: string) => {
  const d = new Date(iso); const today = new Date(); const tmr = at(1, 0);
  const time = d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  if (d.toDateString() === today.toDateString()) return `Today ${time}`;
  if (d.toDateString() === tmr.toDateString()) return `Tomorrow ${time}`;
  return `${d.toLocaleDateString("en-IN", { day: "numeric", month: "short" })} ${time}`;
};

/** Preset chips + "Pick date & time". `allowNone` adds "No reminder" (used by the lead note box). */
export function WhenPicker({ value, onChange, allowNone }: { value: Date | null; onChange: (d: Date | null) => void; allowNone?: boolean }) {
  const presets = useMemo(() => reminderPresets(), []);
  const [sel, setSel] = useState<string>(allowNone ? "none" : presets[0].key);
  const [custom, setCustom] = useState(localInput(at(1, 10)));
  useEffect(() => { if (!allowNone) onChange(presets[0].at()); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (allowNone && value === null) setSel("none"); }, [value, allowNone]);
  const choose = (k: string) => {
    setSel(k);
    onChange(k === "none" ? null : k === "pick" ? (custom ? new Date(custom) : null) : presets.find((p) => p.key === k)!.at());
  };
  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {allowNone && <Chip on={sel === "none"} onClick={() => choose("none")}>No reminder</Chip>}
        {presets.map((p) => <Chip key={p.key} on={sel === p.key} onClick={() => choose(p.key)}>{p.label}</Chip>)}
        <Chip on={sel === "pick"} onClick={() => choose("pick")}>Pick date & time</Chip>
      </div>
      {sel === "pick" && <Input type="datetime-local" className="mt-2" aria-label="Date and time" value={custom} onChange={(e) => { setCustom(e.target.value); onChange(e.target.value ? new Date(e.target.value) : null); }} />}
      {value && <p className="mt-1.5 text-[12px] text-muted">Reminder: {whenLabel(value.toISOString())}</p>}
    </div>
  );
}

export default function ReminderDialog({ lead: initialLead, onClose }: { lead: LeadRef | null; onClose: () => void }) {
  const qc = useQueryClient();
  const { ability } = useAuth();
  const lock = useSubmitLock();
  const [title, setTitle] = useState("");
  const [due, setDue] = useState<Date | null>(null);
  const [lead, setLead] = useState<LeadRef | null>(initialLead);
  const [find, setFind] = useState("");
  const req = useRequiredFields();
  const leads = useQuery({ queryKey: ["lead-search", find], queryFn: () => api(`/v1/leads${qs({ q: find, page_size: 5 })}`), enabled: !lead && find.trim().length >= 2 && ability.can("list", "leads") });

  async function save() {
    if (!req.check([
      { key: "title", value: title, message: "What should we remind you about?" },
      { key: "due", ok: !!due, message: "Pick a date and time" },
    ]) || !due) return;
    const r = await lock.run((key) => api<TaskOut>("/v1/tasks", { method: "POST", idempotencyKey: key, json: { title: title.trim(), due_at: due.toISOString(), lead_id: lead?.id ?? null } }),
      { success: (t) => `Reminder set for ${whenLabel(t.due_at)}` });
    if (r) { qc.invalidateQueries({ queryKey: ["tasks"] }); qc.invalidateQueries({ queryKey: ["dashboard"] }); onClose(); }
  }

  return (
    <Dialog open dirty={!!title.trim()} onClose={() => !lock.pending && onClose()} title="New reminder">
      <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <Field label="Remind me to…" required error={req.errors.title}><Input ref={req.reg("title")} value={title} aria-required aria-invalid={!!req.errors.title || undefined} maxLength={200} onChange={(e) => { setTitle(e.target.value); req.touch("title", e.target.value); }} placeholder="Share the Bali package with Mrs Sharma" /></Field>
        <div ref={req.reg("due")}>
          <span className="mb-1 block text-[12px] font-bold text-muted">When?</span>
          <WhenPicker value={due} onChange={(d) => { setDue(d); req.touch("due", d); }} />
          <FieldError error={req.errors.due} />
        </div>
        <div>
          <span className="mb-1 block text-[12px] font-bold text-muted">For a lead? <span className="font-normal">(optional)</span></span>
          {lead ? (
            <span className="inline-flex items-center gap-2 rounded-full bg-sand px-3 py-1 text-[13px] font-bold text-navy">{lead.label}
              <button type="button" onClick={() => setLead(null)} aria-label="Remove lead"><X className="h-3.5 w-3.5" /></button></span>
          ) : ability.can("list", "leads") ? (
            <div className="relative">
              <Input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Type a name, phone or APX code" aria-label="Find a lead" />
              {(leads.data?.items ?? []).length > 0 && (
                <ul className="absolute inset-x-0 top-11 z-10 divide-y divide-line rounded-[10px] border border-line bg-white shadow-lg">
                  {leads.data.items.map((l: any) => (
                    <li key={l.id}><button type="button" className="w-full px-3 py-2 text-left text-[13px] hover:bg-sand" onClick={() => { setLead({ id: l.id, label: `${l.customer.name} · ${l.code}` }); setFind(""); }}>
                      <b>{l.customer.name}</b> <span className="text-muted">{l.code} · {l.customer.phone}</span></button></li>))}
                </ul>
              )}
            </div>
          ) : null}
        </div>
        <div className="flex items-center justify-between gap-2">
          <p className="hidden text-[11px] text-muted sm:block">Tip: press <kbd className="rounded border border-line px-1">N</kbd> anywhere to add a reminder.</p>
          <div className="flex gap-2"><Button type="button" variant="outline" disabled={lock.pending} onClick={onClose}>Cancel</Button>
            <Button loading={lock.pending}>Save reminder</Button></div>
        </div>
      </form>
    </Dialog>
  );
}
