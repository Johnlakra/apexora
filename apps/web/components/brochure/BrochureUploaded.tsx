"use client";
import { useEffect, useState } from "react";
import { useSubmitLock } from "@/lib/useSubmitLock";
import { Spinner } from "@/components/ui/SubmitButton";
import { resolveCmsImageSrc } from "@/lib/image-hosts";

type Props = { src: string; title: string; fileBase: string; shareUrl: string; backHref: string;
  /** Staff preview of an unpublished package: download only — no Back link or share actions (the public URL would 404). */
  isPreview?: boolean };

const extOf = (type: string, url: string | null) =>
  type.includes("png") ? "png" : type.includes("webp") ? "webp" : type.includes("jpeg") || type.includes("jpg") ? "jpg"
    : ((url ?? "").split("?")[0].match(/\.(png|jpe?g|webp)$/i)?.[1] ?? "jpg").toLowerCase().replace("jpeg", "jpg");

/** The brochure Ankita uploaded (brochure_mode = "uploaded"): show it, download it, share it. */
export default function BrochureUploaded({ src: rawSrc, title, fileBase, shareUrl, backHref, isPreview = false }: Props) {
  // Only http(s) or same-site paths are ever loaded or opened (resolveCmsImageSrc rejects javascript:, data:, etc.).
  const src = resolveCmsImageSrc(rawSrc)?.src ?? null;
  const dl = useSubmitLock(), share = useSubmitLock();
  const [error, setError] = useState<string | null>(null);
  const [canShareFiles, setCanShareFiles] = useState(false);

  useEffect(() => {
    try {
      const probe = new File([new Blob()], "x.jpg", { type: "image/jpeg" });
      setCanShareFiles(typeof navigator.canShare === "function" && navigator.canShare({ files: [probe] }));
    } catch { setCanShareFiles(false); }
  }, []);

  const fetchBlob = async () => {
    if (!src) throw new Error("This brochure image link isn't valid.");
    const res = await fetch(src, { mode: "cors" });
    if (!res.ok) throw new Error(`${res.status}`);
    return res.blob();
  };

  const download = () => {
    setError(null);
    dl.run(async () => {
      try {
        const blob = await fetchBlob();
        const url = URL.createObjectURL(blob);
        const a = Object.assign(document.createElement("a"), { href: url, download: `${fileBase}.${extOf(blob.type, src)}` });
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      } catch {
        // Host without CORS: open the image so it can be saved with a long-press / right-click.
        if (src) window.open(src, "_blank", "noopener,noreferrer");
      }
    }, { release: "always" }).catch((e: Error) => setError(e.message));
  };

  const shareImage = () => {
    setError(null);
    share.run(async () => {
      const blob = await fetchBlob();
      const file = new File([blob], `${fileBase}.${extOf(blob.type, src)}`, { type: blob.type || "image/jpeg" });
      try { await navigator.share({ files: [file], title, text: shareUrl }); }
      catch (e) { if ((e as Error).name !== "AbortError") throw e; }
    }, { release: "always" }).catch((e: Error) => setError(`Couldn't share: ${e.message}`));
  };

  const waShare = `https://wa.me/?text=${encodeURIComponent(`${title} with Apexora Holidays\n${shareUrl}`)}`;
  const btn = "inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 text-[13px] font-bold disabled:cursor-not-allowed disabled:opacity-70";

  return (
    <div className="bro-page">
      <div className="bro-toolbar sticky top-0 z-50 border-b border-gold/30 bg-night/95 text-ivory backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
          {!isPreview && <a href={backHref} className="text-[13px] text-gold2 hover:underline">← Back</a>}
          <div className="ml-auto flex flex-wrap gap-2">
            {canShareFiles && !isPreview && (
              <button type="button" onClick={shareImage} disabled={share.isLocked} aria-busy={share.isPending} className={`${btn} bg-gold text-night`}>
                {share.isPending && <Spinner />}Share image</button>
            )}
            <button type="button" onClick={download} disabled={dl.isLocked || !src} aria-busy={dl.isPending}
              className={`${btn} ${canShareFiles && !isPreview ? "border border-gold2/50 text-gold2" : "bg-gold text-night"}`}>
              {dl.isPending && <Spinner />}{dl.isPending ? "Downloading…" : "Download image"}</button>
            {!isPreview && <a href={waShare} target="_blank" rel="noopener noreferrer" className={`${btn} bg-[#25D366] text-white`}>Share on WhatsApp</a>}
          </div>
        </div>
        {error && <p role="alert" className="px-4 pb-2 text-center text-[12px] text-red-300">{error}</p>}
      </div>
      <div className="bro-stage">
        {src ? <img src={src} alt={`${title} — brochure`} className="bro-upload" />
          : <p className="text-ivory">This brochure image link isn&apos;t valid. Please upload it again in the ERP.</p>}
      </div>
    </div>
  );
}
