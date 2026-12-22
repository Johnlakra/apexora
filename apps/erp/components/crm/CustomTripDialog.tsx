"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, Search } from "lucide-react";
import { api } from "@/lib/api";
import { useSubmitLock } from "@/lib/useSubmitLock";
import { usePackageOptions } from "@/lib/packageOptions";
import type { CustomPackageOut } from "@/lib/types";
import { Button, Dialog, FieldError, Input, useRequiredFields } from "@/components/ui";
import { cn } from "@/lib/utils";

const BLANK = "blank";

/** R32: make a private package for this customer — a copy of any package, or blank — then open it in the editor. */
export default function CustomTripDialog({ lead, onClose }: { lead: any; onClose: () => void }) {
  const router = useRouter();
  const qc = useQueryClient();
  const lock = useSubmitLock();
  const [pick, setPick] = useState<string>(lead.package_id ? String(lead.package_id) : "");
  const [q, setQ] = useState("");
  const req = useRequiredFields();
  const choose = (v: string) => { setPick(v); req.touch("pick", v); };
  const pkgs = usePackageOptions();
  const dests = useQuery({ queryKey: ["dest-options"], queryFn: () => api("/v1/destinations?page_size=200") });
  const destName = (id: number | null | undefined) => dests.data?.items.find((d: any) => d.id === id)?.name ?? "";
  const list = useMemo(() => (pkgs.data ?? []).filter((p) => p.status !== "archived" && (!q || `${p.title} ${destName(p.destination_id)}`.toLowerCase().includes(q.toLowerCase()))), [pkgs.data, q, dests.data]); // eslint-disable-line react-hooks/exhaustive-deps

  async function create() {
    if (!req.check([{ key: "pick", value: pick, message: "Choose a package to copy, or “Start blank”" }])) return;
    const r = await lock.run((key) => api<CustomPackageOut>(`/v1/leads/${lead.id}/custom-package`, { method: "POST", idempotencyKey: key, json: { from_package_id: pick === BLANK ? null : Number(pick) } }),
      { success: "Custom trip created. It's private — it won't appear on the website.", keepLocked: true });
    if (r) { qc.invalidateQueries({ queryKey: ["packages"] }); router.push(`/packages/${r.package_id}?lead=${lead.id}`); }
  }

  return (
    <Dialog open onClose={() => !lock.pending && onClose()} title={`Custom trip for ${lead.customer.name}`} wide>
      <p className="mb-4 flex items-start gap-2 rounded-[10px] bg-violet-50 p-3 text-[13px] text-violet-900"><Lock className="mt-0.5 h-4 w-4 shrink-0" />
        This makes a <b>private</b> package just for this customer. Change hotels, days and prices freely — it never shows on the website, and the original package stays as it is.</p>
      <div className="relative mb-2"><Search className="absolute left-3 top-3 h-4 w-4 text-muted" /><Input className="pl-9" aria-label="Search packages" placeholder="Search packages to copy" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <FieldError error={req.errors.pick} />
      <div ref={req.reg("pick")} role="radiogroup" aria-label="Start from" aria-required aria-invalid={!!req.errors.pick || undefined} className="mt-1 max-h-[50vh] space-y-1.5 overflow-y-auto">
        <Option on={pick === BLANK} onClick={() => choose(BLANK)} title="Start blank" sub="An empty package — add stops, days and prices yourself." />
        {pkgs.isLoading && <p className="p-3 text-[13px] text-muted">Loading packages…</p>}
        {list.map((p) => (
          <Option key={p.id} on={pick === String(p.id)} onClick={() => choose(String(p.id))} title={`Copy “${p.title}”`}
            sub={`${[destName(p.destination_id), `${p.nights} nights`].filter(Boolean).join(" · ")}${p.status === "draft" ? " · draft" : ""}${p.visibility === "private" ? " · private" : ""}${p.id === lead.package_id ? " · the package they enquired about" : ""}`} />
        ))}
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="outline" disabled={lock.pending} onClick={onClose}>Cancel</Button>
        <Button loading={lock.pending} onClick={create}>{lock.pending ? "Creating…" : "Create & open"}</Button>
      </div>
    </Dialog>
  );
}

function Option({ on, onClick, title, sub }: { on: boolean; onClick: () => void; title: string; sub: string }) {
  return (
    <button type="button" role="radio" aria-checked={on} onClick={onClick}
      className={cn("flex w-full items-start gap-3 rounded-[12px] border p-3 text-left", on ? "border-gold bg-gold/5 ring-1 ring-gold" : "border-line hover:bg-sand/40")}>
      <span className={cn("mt-1 h-4 w-4 shrink-0 rounded-full border-2", on ? "border-navy bg-navy shadow-[inset_0_0_0_2px_white]" : "border-line")} />
      <span><b className="text-navy">{title}</b><span className="block text-[12px] text-muted">{sub}</span></span>
    </button>
  );
}
