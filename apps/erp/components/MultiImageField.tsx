"use client";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, ImagePlus, Loader2, X } from "lucide-react";
import { uploadBatch } from "@/lib/api";
import { cn } from "@/lib/utils";
import { previewUrl } from "@/components/ImageField";

const MAX_PER_BATCH = 20;

/**
 * Several photos (testimonial trip photos, package gallery): drag files in or tap to choose, drag thumbnails to
 * reorder (arrow buttons for keyboard/phone), remove. Uploads go through POST /v1/media/batch with `tag`.
 */
export default function MultiImageField({ value, onChange, label, tag, hint, max = 30, onBusyChange }: {
  value: string[]; onChange: (v: string[]) => void; label?: string; tag?: string; hint?: string; max?: number;
  /** lets the form disable Save while uploading */ onBusyChange?: (busy: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const lock = useRef(false);
  const [pct, setPct] = useState<number | null>(null);
  const [over, setOver] = useState(false);
  const [drag, setDrag] = useState<number | null>(null);
  const items = value ?? [];
  const alive = useRef(true);
  const latest = useRef(items); latest.current = items;
  const busyCb = useRef(onBusyChange); busyCb.current = onBusyChange;
  useEffect(() => { alive.current = true; return () => { alive.current = false; if (lock.current) busyCb.current?.(false); }; }, []);

  async function upload(list: FileList | File[] | null) {
    const files = Array.from(list ?? []).filter((f) => f.type.startsWith("image/"));
    if (!files.length || lock.current) return;
    const room = Math.max(0, max - items.length);
    if (!room) return toast.error(`You can add up to ${max} photos.`);
    const take = files.slice(0, Math.min(room, MAX_PER_BATCH));
    if (take.length < files.length) toast.message(`Adding the first ${take.length} photos.`);
    lock.current = true; setPct(0); onBusyChange?.(true);
    try {
      const r = await uploadBatch(take, { tag, onProgress: (n) => alive.current && setPct(n) });
      if (!alive.current) return; // the form was closed meanwhile — don't write into it
      // append to the *current* list (photos may have been removed/reordered during the upload)
      if (r.items.length) { onChange([...latest.current, ...r.items.map((m) => m.url)]); toast.success(`${r.items.length} photo${r.items.length === 1 ? "" : "s"} added — remember to save`); }
      r.errors.forEach((e) => toast.error(`${e.filename ?? "A file"}: ${e.detail}`));
    } catch (e) { if (alive.current) toast.error((e as Error).message); }
    finally { lock.current = false; if (alive.current) { setPct(null); onBusyChange?.(false); if (input.current) input.current.value = ""; } }
  }
  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length || from === to) return;
    const n = [...items]; const [x] = n.splice(from, 1); n.splice(to, 0, x); onChange(n);
  };

  return (
    <div>
      {label && <span className="mb-1 block text-[12px] font-bold text-muted">{label}{hint && <span className="ml-1 font-normal text-muted/70">{hint}</span>}</span>}
      <div onDragOver={(e) => { if (drag === null) { e.preventDefault(); setOver(true); } }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { if (drag !== null) return; e.preventDefault(); setOver(false); upload(e.dataTransfer.files); }}
        className={cn("rounded-[12px] border-2 border-dashed border-line bg-white p-3", over && "border-gold bg-gold/5")}>
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {items.map((u, i) => (
            <li key={`${u}-${i}`} draggable onDragStart={() => setDrag(i)} onDragEnd={() => setDrag(null)}
              onDragOver={(e) => { if (drag !== null) e.preventDefault(); }} onDrop={(e) => { if (drag === null) return; e.preventDefault(); move(drag, i); setDrag(null); }}
              className={cn("group relative aspect-square cursor-grab overflow-hidden rounded-[10px] bg-sand ring-1 ring-line", drag === i && "opacity-40")}>
              <img src={previewUrl(u, 300)} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
              {i === 0 && <span className="absolute left-1 top-1 rounded bg-night/70 px-1.5 text-[10px] font-bold text-ivory">Cover</span>}
              <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label={`Remove photo ${i + 1}`}
                className="absolute right-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-white/90 text-red-700 shadow"><X className="h-4 w-4" /></button>
              <div className="absolute inset-x-1 bottom-1 flex justify-between">
                <button type="button" disabled={i === 0} onClick={() => move(i, i - 1)} aria-label={`Move photo ${i + 1} left`} className="grid h-7 w-7 place-items-center rounded-full bg-white/90 shadow disabled:opacity-0"><ArrowLeft className="h-3.5 w-3.5" /></button>
                <button type="button" disabled={i === items.length - 1} onClick={() => move(i, i + 1)} aria-label={`Move photo ${i + 1} right`} className="grid h-7 w-7 place-items-center rounded-full bg-white/90 shadow disabled:opacity-0"><ArrowRight className="h-3.5 w-3.5" /></button>
              </div>
            </li>
          ))}
          <li>
            <button type="button" onClick={() => input.current?.click()} disabled={pct !== null}
              className="grid aspect-square w-full place-items-center rounded-[10px] bg-sand/60 text-center text-[12px] font-bold text-navy hover:bg-sand disabled:opacity-70">
              {pct !== null ? <span className="grid place-items-center gap-1"><Loader2 className="h-5 w-5 animate-spin text-gold" />{pct < 100 ? `${pct}%` : "Saving…"}</span>
                : <span className="grid place-items-center gap-1 px-1"><ImagePlus className="h-5 w-5 text-gold" />Add photos</span>}
            </button>
          </li>
        </ul>
        <p className="mt-2 text-[11px] text-muted">{items.length ? "Drag to reorder — the first photo is the cover. " : ""}Drop photos here or tap “Add photos”. JPG/PNG/WebP up to 10 MB each.</p>
      </div>
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => upload(e.target.files)} />
    </div>
  );
}
