"use client";
import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Copy, Upload } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import Guard from "@/components/Guard";
import { Button, Empty, PageHeader, Pager, Spinner } from "@/components/ui";

export default function Media() {
  const qc = useQueryClient(); const { ability } = useAuth();
  const [page, setPage] = useState(1); const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const m = useQuery({ queryKey: ["media", page], queryFn: () => api(`/v1/media?page=${page}`) });
  async function upload(files: FileList | null) {
    if (!files?.length) return; setBusy(true);
    for (const f of Array.from(files)) {
      try { const fd = new FormData(); fd.append("file", f); await api("/v1/media", { method: "POST", body: fd }); } catch (e) { toast.error(`${f.name}: ${(e as Error).message}`); }
    }
    setBusy(false); qc.invalidateQueries({ queryKey: ["media"] }); toast.success("Upload finished");
  }
  return (
    <Guard module="media">
      <PageHeader title="Media library" subtitle="Upload photos once and paste their link anywhere (packages, sections, destinations)."
        actions={ability.can("create", "media") && <><Button loading={busy} onClick={() => ref.current?.click()}><Upload className="h-4 w-4" />Upload</Button>
          <input ref={ref} type="file" accept="image/*,application/pdf,video/mp4" multiple hidden onChange={(e) => upload(e.target.files)} /></>} />
      {m.isLoading ? <Spinner /> : !m.data.items.length ? <Empty title="No uploads yet" /> : (
        <><div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-6">{m.data.items.map((x: any) => (
          <figure key={x.id} className="overflow-hidden rounded-[12px] border border-line bg-white">
            {x.mime?.startsWith("image/") ? <img src={x.url} alt={x.alt ?? ""} className="aspect-[4/3] w-full object-cover" /> : <div className="grid aspect-[4/3] place-items-center bg-sand text-[12px]">{x.mime}</div>}
            <figcaption className="flex items-center justify-between gap-1 p-2 text-[11px] text-muted"><span>{x.width ? `${x.width}×${x.height}` : ""}</span>
              <button className="flex items-center gap-1 font-bold text-navy" onClick={() => { navigator.clipboard.writeText(x.url); toast.success("Link copied"); }}><Copy className="h-3 w-3" />Copy link</button></figcaption>
          </figure>))}</div>
          <Pager page={m.data.page} pageSize={m.data.page_size} total={m.data.total} onPage={setPage} /></>
      )}
    </Guard>
  );
}
