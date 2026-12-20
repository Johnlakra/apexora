"use client";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Upload } from "lucide-react";
import { api } from "@/lib/api";
import { WEB_URL } from "@/lib/utils";
import { Button, Input } from "@/components/ui";

export const previewUrl = (u?: string | null) => (u ? (u.startsWith("/") ? `${WEB_URL}${u}` : u) : "");

export default function ImageField({ value, onChange, label }: { value?: string | null; onChange: (v: string) => void; label?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div>
      {label && <span className="mb-1 block text-[12px] font-bold text-muted">{label}</span>}
      <div className="flex gap-2">
        {value && <img src={previewUrl(value)} alt="" className="h-10 w-14 shrink-0 rounded-md object-cover ring-1 ring-line" />}
        <Input value={value ?? ""} placeholder="/img/... or https://..." onChange={(e) => onChange(e.target.value)} />
        <Button type="button" variant="outline" loading={busy} onClick={() => ref.current?.click()} aria-label="Upload image"><Upload className="h-4 w-4" /></Button>
        <input ref={ref} type="file" accept="image/*" hidden onChange={async (e) => {
          const file = e.target.files?.[0]; if (!file) return;
          setBusy(true);
          try { const fd = new FormData(); fd.append("file", file); const m = await api("/v1/media", { method: "POST", body: fd }); onChange(m.url); toast.success("Uploaded"); }
          catch (x) { toast.error((x as Error).message); } finally { setBusy(false); e.target.value = ""; }
        }} />
      </div>
    </div>
  );
}
