"use client";
import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, Copy, FileText, Film, Loader2, Search, Trash2, Upload, XCircle } from "lucide-react";
import { api, qs, uploadBatch } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import type { MediaOut, Page } from "@/lib/types";
import Guard from "@/components/Guard";
import { previewUrl } from "@/components/ImageField";
import { Button, ConfirmDialog, Empty, ErrorBox, Input, PageHeader, Pager, Select, SkeletonRows } from "@/components/ui";

const MAX_BATCH = 20;
type FileRow = { name: string; size: number; state: "waiting" | "uploading" | "done" | "error"; detail?: string };
const KINDS = [{ value: "", label: "All files" }, { value: "image", label: "Photos" }, { value: "pdf", label: "PDFs" }, { value: "video", label: "Videos" }];
const mb = (b?: number | null) => (b ? `${(b / 1024 / 1024).toFixed(b > 1024 * 1024 ? 1 : 2)} MB` : "");

function MediaLibrary() {
  const qc = useQueryClient();
  const { ability } = useAuth();
  const [f, setF] = useState({ kind: "", tag: "", q: "", page: 1 });
  const [uploadTag, setUploadTag] = useState("");
  const [rows, setRows] = useState<FileRow[]>([]);
  const [pct, setPct] = useState<number | null>(null);
  const [over, setOver] = useState(false);
  const [del, setDel] = useState<MediaOut | null>(null);
  const lock = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const m = useQuery({ queryKey: ["media", f], queryFn: () => api<Page<MediaOut>>(`/v1/media${qs({ ...f, page_size: 48 })}`) });
  const tags = useQuery({ queryKey: ["media-tags"], queryFn: () => api<string[]>("/v1/media/tags") });
  const canUpload = ability.can("create", "media");

  async function upload(list: FileList | null) {
    const files = Array.from(list ?? []);
    if (!files.length || lock.current) return;
    lock.current = true;
    const chunks: File[][] = [];
    for (let i = 0; i < files.length; i += MAX_BATCH) chunks.push(files.slice(i, i + MAX_BATCH));
    setRows(files.map((x) => ({ name: x.name, size: x.size, state: "waiting" })));
    let ok = 0; let bad = 0;
    const mark = (names: string[], patch: (n: string) => Partial<FileRow>) => setRows((r) => r.map((x) => (names.includes(x.name) ? { ...x, ...patch(x.name) } : x)));
    try {
      for (const chunk of chunks) {
        const names = chunk.map((x) => x.name);
        mark(names, () => ({ state: "uploading" })); setPct(0);
        try {
          const r = await uploadBatch(chunk, { tag: uploadTag.trim().toLowerCase() || undefined, onProgress: setPct });
          const errs = new Map(r.errors.map((e) => [e.filename ?? "", e.detail]));
          mark(names, (n) => (errs.has(n) ? { state: "error", detail: errs.get(n) } : { state: "done" }));
          ok += r.items.length; bad += r.errors.length;
        } catch (e) { mark(names, () => ({ state: "error", detail: (e as Error).message })); bad += chunk.length; }
      }
    } finally {
      lock.current = false; setPct(null); if (input.current) input.current.value = "";
      qc.invalidateQueries({ queryKey: ["media"] }); qc.invalidateQueries({ queryKey: ["media-tags"] });
    }
    if (ok) toast.success(`${ok} file${ok === 1 ? "" : "s"} uploaded`);
    if (bad) toast.error(`${bad} file${bad === 1 ? "" : "s"} could not be uploaded — see the list`);
  }
  async function remove() {
    if (!del) return;
    try { await api(`/v1/media/${del.id}`, { method: "DELETE" }); toast.success("File deleted"); setDel(null); qc.invalidateQueries({ queryKey: ["media"] }); }
    catch (e) { toast.error((e as Error).message); }
  }
  const copy = (u: string) => navigator.clipboard.writeText(u).then(() => toast.success("Link copied — paste it into any image field"));
  const busy = pct !== null;

  return (
    <>
      <PageHeader title="Media library" subtitle="Every photo, PDF and video you've uploaded. Copy a link to use a file anywhere."
        actions={canUpload && <Button loading={busy} onClick={() => input.current?.click()}>{!busy && <Upload className="h-4 w-4" />}Upload files</Button>} />
      <input ref={input} type="file" accept="image/*,application/pdf,video/mp4" multiple hidden onChange={(e) => upload(e.target.files)} />

      {canUpload && (
        <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); upload(e.dataTransfer.files); }}
          className={cn("mb-5 rounded-[16px] border-2 border-dashed border-line bg-white p-5", over && "border-gold bg-gold/5")}>
          <div className="flex flex-wrap items-center gap-3">
            <Upload className="h-6 w-6 text-gold" />
            <div className="min-w-[200px] flex-1"><p className="font-bold text-navy">Drop photos here, or tap “Upload files”</p>
              <p className="text-[12px] text-muted">Up to {MAX_BATCH} at a time. Photos up to 10 MB; PDFs and MP4 videos too.</p></div>
            <label className="flex items-center gap-2 text-[12px] font-bold text-muted">Label (optional)
              <Input className="h-9 w-40" list="media-tag-list" placeholder="e.g. bali" value={uploadTag} onChange={(e) => setUploadTag(e.target.value.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40))} /></label>
            <datalist id="media-tag-list">{tags.data?.map((t) => <option key={t} value={t} />)}</datalist>
          </div>
          {rows.length > 0 && (
            <ul className="mt-4 divide-y divide-line rounded-[12px] border border-line" aria-live="polite">
              {rows.map((r, i) => (
                <li key={`${r.name}-${i}`} className="flex items-center gap-3 px-3 py-2 text-[13px]">
                  {r.state === "done" ? <CheckCircle2 className="h-4 w-4 shrink-0 text-green-700" /> : r.state === "error" ? <XCircle className="h-4 w-4 shrink-0 text-red-700" />
                    : r.state === "uploading" ? <Loader2 className="h-4 w-4 shrink-0 animate-spin text-gold" /> : <span className="h-4 w-4 shrink-0 rounded-full border border-line" />}
                  <span className="min-w-0 flex-1 truncate">{r.name} <span className="text-muted">{mb(r.size)}</span></span>
                  <span className={cn("shrink-0 text-[12px]", r.state === "error" ? "text-red-700" : "text-muted")}>
                    {r.state === "uploading" ? (pct !== null && pct < 100 ? `${pct}%` : "Saving…") : r.state === "error" ? r.detail : r.state === "done" ? "Uploaded" : "Waiting"}</span>
                </li>
              ))}
            </ul>
          )}
          {rows.length > 0 && !busy && <Button size="sm" variant="ghost" className="mt-2" onClick={() => setRows([])}>Clear list</Button>}
        </div>
      )}

      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-[200px] flex-1"><Search className="absolute left-3 top-3 h-4 w-4 text-muted" />
          <Input className="pl-9" aria-label="Search files" placeholder="Search by file name or description" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value, page: 1 })} /></div>
        <Select className="w-full sm:w-40" aria-label="File type" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value, page: 1 })}>{KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}</Select>
        <Select className="w-full sm:w-44" aria-label="Label" value={f.tag} onChange={(e) => setF({ ...f, tag: e.target.value, page: 1 })}>
          <option value="">Any label</option>{tags.data?.map((t) => <option key={t} value={t}>{t}</option>)}</Select>
      </div>

      {m.isLoading ? <SkeletonRows rows={4} /> : m.error ? <ErrorBox error={m.error} /> : !m.data?.items.length ? (
        <Empty title={f.q || f.kind || f.tag ? "No files match" : "No uploads yet"}>{f.q || f.kind || f.tag ? "Try clearing the filters." : "Drop your first photos in the box above."}</Empty>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">{m.data.items.map((x) => (
            <figure key={x.id} className="overflow-hidden rounded-[12px] border border-line bg-white">
              <a href={x.delivery_url || x.url} target="_blank" rel="noreferrer" className="block">
                {x.kind === "image" ? <img src={previewUrl(x.delivery_url || x.url, 400)} alt={x.alt ?? x.original_name ?? ""} loading="lazy" className="aspect-[4/3] w-full object-cover" />
                  : <div className="grid aspect-[4/3] place-items-center bg-sand text-[12px] text-navy">{x.kind === "video" ? <Film className="h-8 w-8 text-gold" /> : <FileText className="h-8 w-8 text-gold" />}</div>}
              </a>
              <figcaption className="space-y-1 p-2 text-[11px] text-muted">
                <p className="truncate font-bold text-ink" title={x.original_name ?? ""}>{x.original_name ?? `File ${x.id}`}</p>
                <p className="truncate">{[x.width ? `${x.width}×${x.height}` : "", mb(x.size_bytes), x.tag].filter(Boolean).join(" · ")}</p>
                <div className="flex items-center justify-between gap-1 pt-1">
                  <button className="flex items-center gap-1 rounded px-1 py-0.5 font-bold text-navy hover:bg-sand" onClick={() => copy(x.url)}><Copy className="h-3.5 w-3.5" />Copy link</button>
                  {ability.can("delete", "media") && <button className="rounded p-1 text-red-700 hover:bg-red-50" onClick={() => setDel(x)} aria-label={`Delete ${x.original_name ?? "file"}`}><Trash2 className="h-3.5 w-3.5" /></button>}
                </div>
              </figcaption>
            </figure>))}</div>
          <Pager page={m.data.page} pageSize={m.data.page_size} total={m.data.total} onPage={(p) => setF({ ...f, page: p })} />
        </>
      )}
      <ConfirmDialog open={!!del} title="Delete this file?" onClose={() => setDel(null)} onConfirm={remove} confirmLabel="Delete file">
        {del?.kind === "image" && <img src={previewUrl(del.delivery_url || del.url, 400)} alt="" className="mb-3 max-h-40 rounded-[10px] object-cover" />}
        <p>If this file is used on the website (a package, a review, a page section), <b>that spot will show a broken image</b> until you pick another one.</p>
        <p className="mt-2 text-muted">This can&apos;t be undone.</p>
      </ConfirmDialog>
    </>
  );
}
export default function Page() { return <Guard module="media"><MediaLibrary /></Guard>; }
