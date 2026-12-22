"use client";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Copy, ExternalLink, FileImage, FileText, Loader2, Send } from "lucide-react";
import { formatINR } from "@apexora/shared";
import { api } from "@/lib/api";
import { fmtDate } from "@/lib/utils";
import QuoteMargin from "@/components/crm/QuoteMargin";
import { quoteBrochureLink } from "@/components/packages/brochure";
import { Badge, Button, Card } from "@/components/ui";

type Link = { share_url: string; token: string };

/** Customer quotes with PDF / Brochure / Link / Send — each button locks only its own row while working. */
export default function QuotesCard({ leadId, quotes, links, setLinks, onChanged, action }: {
  leadId: string; quotes: any[] | undefined; links: Record<number, Link>; setLinks: (f: (s: Record<number, Link>) => Record<number, Link>) => void;
  onChanged: () => void; action?: React.ReactNode;
}) {
  const busyRef = useRef(new Set<string>());
  const [busy, setBusy] = useState<string[]>([]);
  const isBusy = (k: string) => busy.includes(k);

  async function rowLock(k: string, fn: () => Promise<void>) {
    if (busyRef.current.has(k)) return;
    busyRef.current.add(k); setBusy((b) => [...b, k]);
    try { await fn(); } catch (e) { toast.error((e as Error).message); }
    finally { busyRef.current.delete(k); setBusy((b) => b.filter((x) => x !== k)); }
  }
  async function shareLink(qid: number): Promise<Link> {
    if (links[qid]) return links[qid];
    const r = await api(`/v1/quotes/${qid}/share-link`, { method: "POST" });
    const v = { share_url: r.share_url, token: r.share_token }; setLinks((s) => ({ ...s, [qid]: v })); return v;
  }
  /** Open a tab synchronously (inside the click, so popup blockers allow it), then point it at the URL once known. */
  async function openLater(url: () => Promise<string>) {
    const w = window.open("about:blank", "_blank");
    try { const u = await url(); if (w) w.location.href = u; else window.open(u, "_blank"); }
    catch (e) { w?.close(); throw e; }
  }
  const pdf = (qid: number) => rowLock(`pdf-${qid}`, () => openLater(async () => {
    const l = await shareLink(qid); const r = await api(`/v1/quotes/${qid}/pdf?token=${l.token}`, { method: "POST" }); onChanged(); return r.pdf_url;
  }));
  const brochure = (qid: number) => rowLock(`bro-${qid}`, () => openLater(async () => quoteBrochureLink((await shareLink(qid)).token)));
  const copy = (qid: number) => rowLock(`link-${qid}`, async () => { const s = await shareLink(qid); await navigator.clipboard.writeText(s.share_url); toast.success("Link copied"); });
  const send = (qid: number) => rowLock(`send-${qid}`, () => openLater(async () => {
    const l = await shareLink(qid); const r = await api(`/v1/quotes/${qid}/send?token=${l.token}`, { method: "POST" });
    toast.success(r.emailed ? "Emailed to the customer — WhatsApp is open" : "WhatsApp is open with the message"); onChanged(); return r.whatsapp_url;
  }));
  const spin = (k: string, icon: React.ReactNode) => (isBusy(k) ? <Loader2 className="h-4 w-4 animate-spin" /> : icon);

  return (
    <Card title="Quotes" action={action}>
      {!quotes?.length ? <p className="text-[13px] text-muted">No quotes yet. Tap <b>New quote</b> — pick a package, hotel class and travellers; the customer gets a branded PDF and link.</p> : (
        <ul className="divide-y divide-line">{quotes.map((q) => (
          <li key={q.id} className="flex flex-wrap items-center gap-3 py-3">
            <div className="min-w-[180px] flex-1">
              <p className="font-bold">{q.number} <Badge tone={q.status} className="ml-1">{q.status}</Badge></p>
              <p className="text-[12px] text-muted">{q.selection.hotel_class}★ · {q.selection.adults} adults{q.selection.child_ages?.length ? ` + ${q.selection.child_ages.length} child` : ""} · valid till {q.valid_until}
                {q.first_opened_at ? ` · opened ${q.open_count}× (first ${fmtDate(q.first_opened_at, true)})` : " · not opened yet"}</p>
            </div>
            <p className="font-serif text-[22px] text-navy">{formatINR(q.total_paise)}</p>
            <div className="flex flex-wrap gap-1.5">
              <Button size="sm" variant="outline" disabled={isBusy(`pdf-${q.id}`)} onClick={() => pdf(q.id)}>{spin(`pdf-${q.id}`, <FileText className="h-4 w-4" />)}PDF</Button>
              <Button size="sm" variant="outline" disabled={isBusy(`bro-${q.id}`)} onClick={() => brochure(q.id)} title="One-image brochure for WhatsApp">{spin(`bro-${q.id}`, <FileImage className="h-4 w-4" />)}Brochure</Button>
              <Button size="sm" variant="outline" disabled={isBusy(`link-${q.id}`)} onClick={() => copy(q.id)}>{spin(`link-${q.id}`, <Copy className="h-4 w-4" />)}Link</Button>
              {links[q.id] && <a href={links[q.id].share_url} target="_blank" rel="noreferrer" aria-label="Open the customer's page"><Button size="sm" variant="ghost"><ExternalLink className="h-4 w-4" /></Button></a>}
              <Button size="sm" variant="gold" disabled={isBusy(`send-${q.id}`)} onClick={() => send(q.id)}>{spin(`send-${q.id}`, <Send className="h-4 w-4" />)}Send</Button>
            </div>
            <QuoteMargin q={q} leadId={leadId} />
          </li>
        ))}</ul>
      )}
    </Card>
  );
}
