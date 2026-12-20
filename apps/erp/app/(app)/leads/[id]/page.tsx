"use client";
import { use, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, FileText, MessageCircle, Phone, Mail, Send, Plus, ExternalLink, Copy } from "lucide-react";
import { formatINR, SOURCE_LABELS, STAGE_LABELS } from "@apexora/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fmtDate, WEB_URL } from "@/lib/utils";
import Guard from "@/components/Guard";
import QuoteBuilder from "@/components/crm/QuoteBuilder";
import { Badge, Button, Card, Dialog, ErrorBox, Field, Input, Select, Spinner, Textarea } from "@/components/ui";

const ICON: Record<string, any> = { call: Phone, whatsapp: MessageCircle, email: Mail, note: FileText };

function LeadDetail({ id }: { id: string }) {
  const qc = useQueryClient();
  const { ability } = useAuth();
  const lead = useQuery({ queryKey: ["lead", id], queryFn: () => api(`/v1/leads/${id}`) });
  const acts = useQuery({ queryKey: ["lead-acts", id], queryFn: () => api(`/v1/leads/${id}/activities`) });
  const quotes = useQuery({ queryKey: ["lead-quotes", id], queryFn: () => api(`/v1/leads/${id}/quotes`), enabled: ability.can("list", "quotes") });
  const meta = useQuery({ queryKey: ["lead-meta"], queryFn: () => api("/v1/leads/meta") });
  const users = useQuery({ queryKey: ["user-options"], queryFn: () => api("/v1/users/options"), enabled: ability.can("assign", "leads") });
  const [note, setNote] = useState({ type: "call", body: "", follow: "" });
  const [lost, setLost] = useState<{ open: boolean; reason: string }>({ open: false, reason: "" });
  const [builder, setBuilder] = useState(false);
  const [links, setLinks] = useState<Record<number, { share_url: string; token: string }>>({});
  const refresh = () => { qc.invalidateQueries({ queryKey: ["lead", id] }); qc.invalidateQueries({ queryKey: ["lead-acts", id] }); qc.invalidateQueries({ queryKey: ["lead-quotes", id] }); qc.invalidateQueries({ queryKey: ["leads"] }); };
  const err = (e: unknown) => toast.error((e as Error).message);

  const stage = useMutation({ mutationFn: (b: any) => api(`/v1/leads/${id}/stage`, { method: "POST", json: b }), onSuccess: () => { refresh(); toast.success("Stage updated"); }, onError: err });
  const assign = useMutation({ mutationFn: (uid: number | null) => api(`/v1/leads/${id}/assign`, { method: "POST", json: { user_id: uid } }), onSuccess: () => { refresh(); toast.success("Assigned"); }, onError: err });
  const addAct = useMutation({
    mutationFn: () => api(`/v1/leads/${id}/activities`, { method: "POST", json: { type: note.type, body: note.body, next_follow_up_at: note.follow ? new Date(note.follow).toISOString() : null } }),
    onSuccess: () => { setNote({ type: "call", body: "", follow: "" }); refresh(); toast.success("Saved"); }, onError: err,
  });
  const followUp = useMutation({ mutationFn: (v: string) => api(`/v1/leads/${id}`, { method: "PUT", json: { next_follow_up_at: v ? new Date(v).toISOString() : null } }), onSuccess: refresh, onError: err });

  async function shareLink(qid: number) {
    if (links[qid]) return links[qid];
    const r = await api(`/v1/quotes/${qid}/share-link`, { method: "POST" });
    const v = { share_url: r.share_url, token: r.share_token }; setLinks((s) => ({ ...s, [qid]: v })); return v;
  }
  async function genPdf(qid: number) {
    const t = toast.loading("Creating PDF…");
    try { const l = await shareLink(qid); const r = await api(`/v1/quotes/${qid}/pdf?token=${l.token}`, { method: "POST" }); toast.success("PDF ready", { id: t }); window.open(r.pdf_url, "_blank"); refresh(); }
    catch (e) { toast.error((e as Error).message, { id: t }); }
  }
  async function send(qid: number) {
    try { const l = await shareLink(qid); const r = await api(`/v1/quotes/${qid}/send?token=${l.token}`, { method: "POST" });
      toast.success(r.emailed ? "Emailed to customer. Opening WhatsApp…" : "Opening WhatsApp…"); window.open(r.whatsapp_url, "_blank"); refresh(); }
    catch (e) { err(e); }
  }

  if (lead.isLoading) return <Spinner />;
  if (lead.error) return <ErrorBox error={lead.error} />;
  const l = lead.data;
  const phoneDigits = (l.customer.phone ?? "").replace(/\D/g, "");
  const canEdit = ability.can("update", "leads");

  return (
    <>
      <Link href="/leads" className="mb-4 inline-flex items-center gap-1 text-[13px] font-bold text-muted hover:text-navy"><ArrowLeft className="h-4 w-4" />All leads</Link>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[12px] font-bold tracking-widest text-gold">{l.code} · {SOURCE_LABELS[l.source] ?? l.source}</p>
          <h1 className="text-[38px] leading-none text-navy">{l.customer.name}</h1>
          <p className="mt-1 text-muted">{l.package_title ?? l.destination_name ?? "No package chosen"} · received {fmtDate(l.created_at, true)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {l.customer.phone && <a href={`tel:${l.customer.phone}`}><Button variant="outline"><Phone className="h-4 w-4" />Call</Button></a>}
          {phoneDigits && <a href={`https://wa.me/${phoneDigits}?text=${encodeURIComponent(`Hi ${l.customer.name.split(" ")[0]}, this is Apexora Holidays about your enquiry ${l.code}.`)}`} target="_blank" rel="noreferrer"><Button variant="outline"><MessageCircle className="h-4 w-4" />WhatsApp</Button></a>}
          {l.customer.email && <a href={`mailto:${l.customer.email}?subject=${encodeURIComponent(`Your Apexora enquiry ${l.code}`)}`}><Button variant="outline"><Mail className="h-4 w-4" />Email</Button></a>}
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
        <div className="space-y-4">
          <Card title="Pipeline">
            <div className="flex flex-wrap gap-1.5">
              {(meta.data?.stages ?? []).map((s: string) => (
                <button key={s} disabled={!canEdit || stage.isPending} onClick={() => s === "lost" ? setLost({ open: true, reason: "" }) : stage.mutate({ stage: s })}
                  className={`rounded-full px-3 py-1.5 text-[12px] font-bold transition ${l.stage === s ? "bg-navy text-ivory" : "bg-sand text-navy hover:bg-gold2/50"} disabled:opacity-60`}>{STAGE_LABELS[s]}</button>
              ))}
            </div>
            {l.stage === "lost" && l.lost_reason && <p className="mt-3 text-[13px] text-red-700">Lost: {l.lost_reason}</p>}
          </Card>

          <Card title="Quotes & itineraries" action={ability.can("create", "quotes") && <Button size="sm" onClick={() => setBuilder(true)}><Plus className="h-4 w-4" />New quote</Button>}>
            {!quotes.data?.length ? <p className="text-muted">No quotes yet. Create one from a package — the customer gets a branded PDF.</p> : (
              <ul className="divide-y divide-line">
                {quotes.data.map((q: any) => (
                  <li key={q.id} className="flex flex-wrap items-center gap-3 py-3">
                    <div className="min-w-[180px] flex-1">
                      <p className="font-bold">{q.number} <Badge tone={q.status} className="ml-1">{q.status}</Badge></p>
                      <p className="text-[12px] text-muted">{q.selection.hotel_class}★ · {q.selection.adults} adults{q.selection.child_ages?.length ? ` + ${q.selection.child_ages.length} child` : ""} · valid till {q.valid_until}
                        {q.first_opened_at ? ` · opened ${q.open_count}× (first ${fmtDate(q.first_opened_at, true)})` : " · not opened yet"}</p>
                    </div>
                    <p className="font-serif text-[22px] text-navy">{formatINR(q.total_paise)}</p>
                    <div className="flex gap-1.5">
                      <Button size="sm" variant="outline" onClick={() => genPdf(q.id)}><FileText className="h-4 w-4" />PDF</Button>
                      <Button size="sm" variant="outline" onClick={async () => { const s = await shareLink(q.id); await navigator.clipboard.writeText(s.share_url); toast.success("Link copied"); }}><Copy className="h-4 w-4" />Link</Button>
                      {links[q.id] && <a href={links[q.id].share_url} target="_blank" rel="noreferrer"><Button size="sm" variant="ghost"><ExternalLink className="h-4 w-4" /></Button></a>}
                      <Button size="sm" variant="gold" onClick={() => send(q.id)}><Send className="h-4 w-4" />Send</Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Activity">
            {canEdit && (
              <div className="mb-5 grid gap-2 rounded-[12px] bg-sand/60 p-3 sm:grid-cols-[140px_1fr]">
                <Select value={note.type} onChange={(e) => setNote({ ...note, type: e.target.value })}>
                  <option value="call">Call</option><option value="whatsapp">WhatsApp</option><option value="email">Email</option><option value="meeting">Meeting</option><option value="note">Note</option></Select>
                <Textarea className="min-h-[44px]" placeholder="What happened? Next step?" value={note.body} onChange={(e) => setNote({ ...note, body: e.target.value })} />
                <Field label="Next follow-up (optional)" className="sm:col-span-1"><Input type="datetime-local" value={note.follow} onChange={(e) => setNote({ ...note, follow: e.target.value })} /></Field>
                <div className="flex items-end justify-end"><Button disabled={!note.body.trim()} loading={addAct.isPending} onClick={() => addAct.mutate()}>Save activity</Button></div>
              </div>
            )}
            <ol className="relative space-y-4 border-l border-line pl-5">
              {(acts.data ?? []).map((a: any) => {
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
          </Card>
        </div>

        <div className="space-y-4">
          <Card title="Customer">
            <dl className="space-y-2 text-[13px]">
              {[["Phone", l.customer.phone], ["Email", l.customer.email], ["City", l.customer.city]].map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="text-muted">{k}</dt><dd className="text-right font-bold">{v || "—"}</dd></div>)}
            </dl>
          </Card>
          <Card title="Trip">
            <dl className="space-y-2 text-[13px]">
              {[["Package", l.package_title], ["Destination", l.destination_name], ["Travel", l.travel_date ?? l.travel_month], ["Travellers", `${l.adults} adults${l.children ? `, ${l.children} children (${l.child_ages.join(", ")})` : ""}`], ["Budget", l.budget_band]].map(([k, v]) =>
                <div key={k} className="flex justify-between gap-3"><dt className="text-muted">{k}</dt><dd className="text-right font-bold">{v || "—"}</dd></div>)}
            </dl>
            {l.message && <p className="mt-3 rounded-[10px] bg-sand/60 p-3 text-[13px]">“{l.message}”</p>}
          </Card>
          <Card title="Owner & follow-up">
            {ability.can("assign", "leads") ? (
              <Field label="Assigned to"><Select value={l.assigned_to ?? ""} onChange={(e) => assign.mutate(e.target.value ? Number(e.target.value) : null)}>
                <option value="">Unassigned</option>{(users.data ?? []).map((u: any) => <option key={u.id} value={u.id}>{u.name}</option>)}</Select></Field>
            ) : <p className="text-[13px]">Assigned to <b>{l.assignee?.name ?? "—"}</b></p>}
            <Field label="Next follow-up" className="mt-3"><Input type="datetime-local" disabled={!canEdit}
              defaultValue={l.next_follow_up_at ? new Date(new Date(l.next_follow_up_at).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ""}
              onBlur={(e) => followUp.mutate(e.target.value)} /></Field>
          </Card>
          <Card title="Source">
            <dl className="space-y-2 text-[12px]">
              {[["Source", SOURCE_LABELS[l.source] ?? l.source], ["UTM source", l.utm_source], ["UTM medium", l.utm_medium], ["Campaign", l.utm_campaign], ["Referrer", l.referrer_url]].map(([k, v]) =>
                <div key={k} className="flex justify-between gap-3"><dt className="text-muted">{k}</dt><dd className="max-w-[200px] truncate text-right" title={v ?? ""}>{v || "—"}</dd></div>)}
            </dl>
          </Card>
        </div>
      </div>

      <Dialog open={lost.open} onClose={() => setLost({ open: false, reason: "" })} title="Mark as lost">
        <Field label="Why was this lead lost?"><Select value={lost.reason} onChange={(e) => setLost({ ...lost, reason: e.target.value })}>
          <option value="">Choose a reason</option>{["Price too high", "Booked elsewhere", "Dates not available", "Not reachable", "Plan cancelled", "Visa issue", "Other"].map((r) => <option key={r}>{r}</option>)}</Select></Field>
        <div className="mt-4 flex justify-end gap-2"><Button variant="outline" onClick={() => setLost({ open: false, reason: "" })}>Cancel</Button>
          <Button variant="destructive" disabled={!lost.reason} onClick={() => { stage.mutate({ stage: "lost", lost_reason: lost.reason }); setLost({ open: false, reason: "" }); }}>Mark lost</Button></div>
      </Dialog>
      {builder && <QuoteBuilder lead={l} onClose={() => setBuilder(false)} onCreated={(q) => { setLinks((s) => ({ ...s, [q.id]: { share_url: q.share_url, token: q.share_token } })); refresh(); }} />}
    </>
  );
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <Guard module="leads" action="view"><LeadDetail id={id} /></Guard>;
}
