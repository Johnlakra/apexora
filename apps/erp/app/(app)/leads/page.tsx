"use client";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Download, Plus, Search } from "lucide-react";
import { SOURCE_LABELS, STAGE_LABELS } from "@apexora/shared";
import { api, qs } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fmtDate } from "@/lib/utils";
import Guard from "@/components/Guard";
import NewLeadDialog from "@/components/crm/NewLeadDialog";
import { Badge, Button, ErrorBox, Input, PageHeader, Pager, Select, SkeletonRows, Table, Td, Th, Empty } from "@/components/ui";

function Leads() {
  const sp = useSearchParams();
  const router = useRouter();
  const { ability } = useAuth();
  const [q, setQ] = useState(sp.get("q") ?? "");
  const [newOpen, setNewOpen] = useState(false);
  const [prefill, setPrefill] = useState<{ name?: string; phone?: string } | undefined>();
  const f = { q: sp.get("q") ?? "", stage: sp.getAll("stage"), source: sp.get("source") ?? "", customer_type: sp.get("customer_type") ?? "", follow_up: sp.get("follow_up") ?? "",
    unassigned: sp.get("unassigned") ?? "", page: Number(sp.get("page") ?? 1) };
  const set = (patch: Record<string, string | string[] | number | null>) => {
    const next = new URLSearchParams(sp.toString());
    Object.entries({ ...patch, page: patch.page ?? 1 }).forEach(([k, v]) => {
      next.delete(k);
      (Array.isArray(v) ? v : [v]).forEach((x) => x !== null && x !== "" && next.append(k, String(x)));
    });
    router.replace(`/leads?${next}`);
  };
  useEffect(() => { const t = setTimeout(() => q !== f.q && set({ q }), 350); return () => clearTimeout(t); });
  const meta = useQuery({ queryKey: ["lead-meta"], queryFn: () => api("/v1/leads/meta") });
  const { data, error, isLoading } = useQuery({
    queryKey: ["leads", f], queryFn: () => api(`/v1/leads${qs({ ...f, unassigned: f.unassigned ? "true" : undefined, page_size: 25 })}`),
    refetchInterval: 60_000,
  });

  async function exportCsv() {
    const blob = await api<Blob>("/v1/leads/export");
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "apexora-leads.csv"; a.click();
  }

  return (
    <>
      <PageHeader title="Leads & enquiries" subtitle={ability.scope("leads") === "own" ? "Leads assigned to you" : "Every enquiry from the website, WhatsApp, calls and more"}
        actions={<>
          {ability.can("export", "leads") && <Button variant="outline" onClick={exportCsv}><Download className="h-4 w-4" />Export CSV</Button>}
          {ability.can("create", "leads") && <Button onClick={() => setNewOpen(true)}><Plus className="h-4 w-4" />New lead</Button>}
        </>} />
      <div className="mb-3 flex flex-wrap gap-2">
        <div className="relative min-w-[240px] flex-1"><Search className="absolute left-3 top-3 h-4 w-4 text-muted" />
          <Input className="pl-9" placeholder="Search name, phone, email or APX code" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <Select className="w-44" value={f.source} onChange={(e) => set({ source: e.target.value })}>
          <option value="">All sources</option>{(meta.data?.sources ?? []).map((s: string) => <option key={s} value={s}>{SOURCE_LABELS[s] ?? s}</option>)}</Select>
        <Select className="w-40" aria-label="Business type" value={f.customer_type} onChange={(e) => set({ customer_type: e.target.value })}>
          <option value="">B2B &amp; B2C</option><option value="b2c">B2C (direct customers)</option><option value="b2b">B2B (agents/partners)</option></Select>
        <Select className="w-44" value={f.follow_up} onChange={(e) => set({ follow_up: e.target.value })}>
          <option value="">Any follow-up</option><option value="today">Follow-up today</option><option value="overdue">Overdue</option><option value="upcoming">Upcoming</option></Select>
      </div>
      <div className="mb-4 flex flex-wrap gap-1.5">
        <button onClick={() => set({ stage: [] })} className={`rounded-full px-3 py-1 text-[12px] font-bold ${!f.stage.length ? "bg-navy text-ivory" : "bg-white ring-1 ring-line"}`}>All stages</button>
        {(meta.data?.stages ?? []).map((s: string) => {
          const on = f.stage.includes(s);
          return <button key={s} onClick={() => set({ stage: on ? f.stage.filter((x) => x !== s) : [...f.stage, s] })}
            className={`rounded-full px-3 py-1 text-[12px] font-bold ${on ? "bg-navy text-ivory" : "bg-white ring-1 ring-line"}`}>{STAGE_LABELS[s]}</button>;
        })}
        {ability.scope("leads") === "all" && <button onClick={() => set({ unassigned: f.unassigned ? null : "1" })}
          className={`rounded-full px-3 py-1 text-[12px] font-bold ${f.unassigned ? "bg-gold text-night" : "bg-white ring-1 ring-line"}`}>Unassigned</button>}
      </div>
      {isLoading ? <SkeletonRows /> : error ? <ErrorBox error={error} /> : !data.items.length ? (
        <Empty title={f.q ? `No lead found for “${f.q}”` : "No leads match"}>
          {f.q && ability.can("create", "leads") ? <>
            <p>Is this a new enquiry?</p>
            <Button className="mt-3" onClick={() => { const digits = f.q.replace(/[\s+()-]/g, ""); setPrefill(/^\d{6,}$/.test(digits) ? { phone: f.q } : { name: f.q }); setNewOpen(true); }}>
              <Plus className="h-4 w-4" />Create lead for “{f.q}”</Button>
          </> : "Try clearing filters."}
        </Empty>
      ) : (
        <>
          <ul className="space-y-2 sm:hidden">{data.items.map((l: any) => {
            const overdue = l.next_follow_up_at && new Date(l.next_follow_up_at) < new Date() && !["won", "lost"].includes(l.stage);
            return (
              <li key={l.id}><Link href={`/leads/${l.id}`} className="block rounded-[14px] border border-line bg-white p-3 active:bg-sand/50">
                <div className="flex items-start justify-between gap-2"><p className="font-bold text-navy">{l.customer.name}{l.customer_type === "b2b" && <span className="ml-1.5 rounded bg-navy px-1.5 py-0.5 text-[10px] font-bold text-ivory align-middle">B2B</span>}</p><Badge tone={l.stage}>{STAGE_LABELS[l.stage]}</Badge></div>
                <p className="text-[13px] text-muted">{l.customer.phone} · {l.package_title ?? l.destination_name ?? "No package yet"}</p>
                <p className={`mt-1 text-[12px] ${overdue ? "font-bold text-red-700" : "text-muted"}`}>{l.next_follow_up_at ? `Follow up ${fmtDate(l.next_follow_up_at, true)}` : `Received ${fmtDate(l.created_at, true)}`}</p>
              </Link></li>
            );
          })}</ul>
          <div className="hidden sm:block">
          <Table>
            <thead><tr><Th>Lead</Th><Th>Customer</Th><Th>Interest</Th><Th>Stage</Th><Th>Source</Th><Th>Assigned</Th><Th>Follow-up</Th><Th>Received</Th></tr></thead>
            <tbody>{data.items.map((l: any) => {
              const overdue = l.next_follow_up_at && new Date(l.next_follow_up_at) < new Date() && !["won", "lost"].includes(l.stage);
              return (
                <tr key={l.id} className="cursor-pointer hover:bg-sand/40" onClick={() => router.push(`/leads/${l.id}`)}>
                  <Td><Link href={`/leads/${l.id}`} className="font-bold text-navy hover:underline">{l.code}</Link></Td>
                  <Td><p className="font-bold">{l.customer.name}{l.customer_type === "b2b" && <span className="ml-1.5 rounded bg-navy px-1.5 py-0.5 text-[10px] font-bold text-ivory align-middle">B2B</span>}</p><p className="text-[12px] text-muted">{l.customer.phone}</p></Td>
                  <Td>{l.package_title ?? l.destination_name ?? "—"}<p className="text-[12px] text-muted">{l.adults}A{l.children ? ` + ${l.children}C` : ""}{l.travel_month ? ` · ${l.travel_month}` : ""}</p></Td>
                  <Td><Badge tone={l.stage}>{STAGE_LABELS[l.stage]}</Badge></Td>
                  <Td className="text-[12px]">{SOURCE_LABELS[l.source] ?? l.source}{l.utm_campaign ? <p className="text-muted">{l.utm_campaign}</p> : null}</Td>
                  <Td className="text-[12px]">{l.assignee?.name ?? <span className="text-amber-700">Unassigned</span>}</Td>
                  <Td className={`text-[12px] ${overdue ? "font-bold text-red-700" : ""}`}>{fmtDate(l.next_follow_up_at, true)}</Td>
                  <Td className="text-[12px] text-muted">{fmtDate(l.created_at, true)}</Td>
                </tr>
              );
            })}</tbody>
          </Table>
          </div>
          <Pager page={data.page} pageSize={data.page_size} total={data.total} onPage={(p) => set({ page: p })} />
        </>
      )}
      <NewLeadDialog open={newOpen} initial={prefill} onClose={() => { setNewOpen(false); setPrefill(undefined); }} />
    </>
  );
}
export default function LeadsPage() { return <Guard module="leads"><Suspense><Leads /></Suspense></Guard>; }
