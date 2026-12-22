"use client";
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronDown, FileText, Mail, MessageCircle, Phone } from "lucide-react";
import { SOURCE_LABELS, STAGE_LABELS } from "@apexora/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fmtDate } from "@/lib/utils";
import { Button, Card, Chip, Dialog, Field, Select } from "@/components/ui";

const LOST_REASONS = ["Price too high", "Booked elsewhere", "Dates not available", "Not reachable", "Plan cancelled", "Visa issue", "Other"];
const err = (e: unknown) => toast.error((e as Error).message);

/** Stage as one dropdown (Lost asks why) + who owns the lead. */
export function StageOwnerCard({ l, onChanged }: { l: any; onChanged: () => void }) {
  const { ability } = useAuth();
  const meta = useQuery({ queryKey: ["lead-meta"], queryFn: () => api("/v1/leads/meta") });
  const users = useQuery({ queryKey: ["user-options"], queryFn: () => api("/v1/users/options"), enabled: ability.can("assign", "leads") });
  const [lost, setLost] = useState<string | null>(null);
  const stage = useMutation({ mutationFn: (b: any) => api(`/v1/leads/${l.id}/stage`, { method: "POST", json: b }), onSuccess: () => { onChanged(); toast.success("Stage updated"); }, onError: err });
  const assign = useMutation({ mutationFn: (uid: number | null) => api(`/v1/leads/${l.id}/assign`, { method: "POST", json: { user_id: uid } }), onSuccess: () => { onChanged(); toast.success("Assigned"); }, onError: err });
  const canEdit = ability.can("update", "leads");
  return (
    <Card title="Stage & owner">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Stage"><Select value={l.stage} disabled={!canEdit || stage.isPending}
          onChange={(e) => (e.target.value === "lost" ? setLost("") : stage.mutate({ stage: e.target.value }))}>
          {(meta.data?.stages ?? [l.stage]).map((s: string) => <option key={s} value={s}>{STAGE_LABELS[s] ?? s}</option>)}</Select></Field>
        {ability.can("assign", "leads") ? (
          <Field label="Assigned to"><Select value={l.assigned_to ?? ""} disabled={assign.isPending} onChange={(e) => assign.mutate(e.target.value ? Number(e.target.value) : null)}>
            <option value="">Unassigned</option>{(users.data ?? []).map((u: any) => <option key={u.id} value={u.id}>{u.name}</option>)}</Select></Field>
        ) : <p className="self-end pb-2 text-[13px]">Assigned to <b>{l.assignee?.name ?? "—"}</b></p>}
      </div>
      {l.stage === "lost" && l.lost_reason && <p className="mt-3 text-[13px] text-red-700">Lost: {l.lost_reason}</p>}
      <Dialog open={lost !== null} onClose={() => setLost(null)} title="Mark as lost">
        <Field label="Why was this lead lost?" required><Select value={lost ?? ""} onChange={(e) => setLost(e.target.value)}>
          <option value="">Choose a reason</option>{LOST_REASONS.map((r) => <option key={r}>{r}</option>)}</Select></Field>
        <div className="mt-4 flex justify-end gap-2"><Button variant="outline" onClick={() => setLost(null)}>Cancel</Button>
          <Button variant="destructive" disabled={!lost} onClick={() => { stage.mutate({ stage: "lost", lost_reason: lost }); setLost(null); }}>Mark lost</Button></div>
      </Dialog>
    </Card>
  );
}

const ICON: Record<string, any> = { call: Phone, whatsapp: MessageCircle, email: Mail, note: FileText };
export function ActivityCard({ leadId }: { leadId: string }) {
  const acts = useQuery({ queryKey: ["lead-acts", leadId], queryFn: () => api(`/v1/leads/${leadId}/activities`) });
  return (
    <Card title="Activity">
      {!acts.data?.length ? <p className="text-[13px] text-muted">{acts.isLoading ? "Loading…" : "Nothing logged yet."}</p> : (
        <ol className="relative space-y-4 border-l border-line pl-5">
          {acts.data.map((a: any) => {
            const I = ICON[a.type] ?? FileText;
            return (
              <li key={a.id}>
                <span className="absolute -left-[9px] grid h-[18px] w-[18px] place-items-center rounded-full bg-white ring-1 ring-line"><I className="h-3 w-3 text-gold" /></span>
                <p className="text-[12px] text-muted"><b className="text-ink">{a.type.replace("_", " ")}</b> · {a.by_user?.name ?? "Website"} · {fmtDate(a.at, true)}</p>
                {a.body && <p className="mt-0.5 whitespace-pre-wrap">{a.body}</p>}
                {a.type === "stage_change" && a.meta && <p className="text-[12px] text-muted">{STAGE_LABELS[a.meta.from] ?? a.meta.from} → {STAGE_LABELS[a.meta.to] ?? a.meta.to}{a.meta.lost_reason ? ` (${a.meta.lost_reason})` : ""}</p>}
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}

/** Customer details + B2C/B2B + "Where they came from", collapsed by default. */
export function CustomerCard({ l, onChanged }: { l: any; onChanged: () => void }) {
  const { ability } = useAuth();
  const [open, setOpen] = useState(false);
  const type = useMutation({ mutationFn: (t: string) => api(`/v1/leads/${l.id}`, { method: "PUT", json: { customer_type: t } }), onSuccess: () => { onChanged(); toast.success("Customer type updated"); }, onError: err });
  const row = (k: string, v?: string | null) => <div key={k} className="flex justify-between gap-3"><dt className="text-muted">{k}</dt><dd className="max-w-[220px] truncate text-right font-bold" title={v ?? ""}>{v || "—"}</dd></div>;
  return (
    <Card>
      <button className="flex w-full items-center justify-between gap-2 text-left [@media(pointer:coarse)]:min-h-11" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span><span className="text-[20px] text-navy">Customer & where they came from</span>
          <span className="block text-[12px] text-muted">{[l.customer.phone, l.customer.city, SOURCE_LABELS[l.source] ?? l.source].filter(Boolean).join(" · ")}</span></span>
        <ChevronDown className={`h-5 w-5 shrink-0 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Customer type">
            {[["b2c", "Direct customer (B2C)"], ["b2b", "Travel agent (B2B)"]].map(([k, label]) => (
              <Chip key={k} on={(l.customer_type ?? "b2c") === k} disabled={!ability.can("update", "leads") || type.isPending} onClick={() => (l.customer_type ?? "b2c") !== k && type.mutate(k)}>{label}</Chip>))}
          </div>
          <dl className="space-y-2 text-[13px]">{row("Phone", l.customer.phone)}{row("Email", l.customer.email)}{row("City", l.customer.city)}{row("Received", fmtDate(l.created_at, true))}</dl>
          <dl className="space-y-2 border-t border-line pt-3 text-[12px]">
            {row("Came from", SOURCE_LABELS[l.source] ?? l.source)}{row("Ad source", l.utm_source)}{row("Ad medium", l.utm_medium)}{row("Campaign", l.utm_campaign)}{row("Previous page", l.referrer_url)}
          </dl>
        </div>
      )}
    </Card>
  );
}
