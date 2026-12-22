"use client";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Upload, X } from "lucide-react";
import { uploadBatch } from "@/lib/api";
import { cn, WEB_URL } from "@/lib/utils";
import { Button, Input } from "@/components/ui";

const CLOUDINARY_UPLOAD = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(?!(?:[a-z]_[^/]*,?)+\/)/;

/**
 * URL to *show* an image in the ERP. Relative paths are served by the website. Cloudinary originals get
 * `f_auto,q_auto` (+ width) — the same transform the API's `delivery_url` uses — so previews load fast on a phone.
 * The stored value stays the original URL.
 */
export const previewUrl = (u?: string | null, width?: number) => {
  if (!u) return "";
  if (u.startsWith("/")) return `${WEB_URL}${u}`;
  return u.replace(CLOUDINARY_UPLOAD, `$1f_auto,q_auto${width ? `,c_limit,w_${width}` : ""}/`);
};

/** Single image: paste a link, pick a file, or drop one on the field. Uploads through the media library (R24). */
export default function ImageField({ value, onChange, label, tag, hint, onBusyChange }: { value?: string | null; onChange: (v: string) => void; label?: string; tag?: string; hint?: string; /** lets the form disable Save while uploading */ onBusyChange?: (busy: boolean) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const alive = useRef(true);
  const busyCb = useRef(onBusyChange); busyCb.current = onBusyChange;
  useEffect(() => { alive.current = true; return () => { alive.current = false; if (lock.current) busyCb.current?.(false); }; }, []);

  async function upload(file?: File | null) {
    if (!file || lock.current) return;
    if (!file.type.startsWith("image/")) return toast.error("Please choose an image file (JPG, PNG or WebP).");
    lock.current = true; setBusy(true); onBusyChange?.(true);
    try {
      const r = await uploadBatch([file], { tag });
      if (!alive.current) return; // the form was closed meanwhile — don't write into it
      if (r.items[0]) { onChange(r.items[0].url); toast.success("Photo uploaded"); }
      else toast.error(r.errors[0]?.detail ?? "Upload failed");
    } catch (x) { if (alive.current) toast.error((x as Error).message); }
    finally { lock.current = false; if (alive.current) { setBusy(false); onBusyChange?.(false); if (ref.current) ref.current.value = ""; } }
  }

  return (
    <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); upload(e.dataTransfer.files?.[0]); }}>
      {label && <span className="mb-1 block text-[12px] font-bold text-muted">{label}{hint && <span className="ml-1 font-normal text-muted/70">{hint}</span>}</span>}
      <div className={cn("flex gap-2 rounded-[12px]", over && "ring-2 ring-gold ring-offset-2")}>
        {value && <a href={previewUrl(value)} target="_blank" rel="noreferrer" className="shrink-0"><img src={previewUrl(value, 160)} alt="" className="h-10 w-14 rounded-md object-cover ring-1 ring-line" /></a>}
        <Input value={value ?? ""} placeholder="Upload, drop a photo here, or paste a link" onChange={(e) => onChange(e.target.value)} aria-label={label ?? "Image link"} />
        {value && <Button type="button" variant="ghost" size="icon" onClick={() => onChange("")} aria-label="Remove image"><X className="h-4 w-4" /></Button>}
        <Button type="button" variant="outline" loading={busy} onClick={() => ref.current?.click()} aria-label="Upload image">{!busy && <Upload className="h-4 w-4" />}<span className="hidden sm:inline">Upload</span></Button>
        <input ref={ref} type="file" accept="image/*" hidden onChange={(e) => upload(e.target.files?.[0])} />
      </div>
    </div>
  );
}
