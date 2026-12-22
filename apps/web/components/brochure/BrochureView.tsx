"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { BROCHURE_FORMATS, type BrochureData, type BrochureFormat } from "@/lib/brochure";
import { useSubmitLock } from "@/lib/useSubmitLock";
import { Spinner } from "@/components/ui/SubmitButton";
import BrochureCanvas, { type BrochureCanvasHandle } from "./BrochureCanvas";

type Props = { data: BrochureData; qrDataUrl: string; initialFormat: BrochureFormat; backHref: string;
  /** Staff preview of an unpublished package: downloads only — no Back link or share actions (the public URL would 404). */
  isPreview?: boolean };
type Kind = "png" | "jpg";

const A4_EXPORT_SCALE = 2.5; // 794×1120 → 1985×2800 px (~240 dpi)
const IMAGE_WAIT_MS = 8000;

/** Waits for webfonts and every <img> inside the brochure (successful or not), with a ceiling. */
async function waitForAssets(el: HTMLElement) {
  try { await document.fonts?.ready; } catch { /* ignore */ }
  const imgs = Array.from(el.querySelectorAll("img"));
  await Promise.race([
    Promise.all(imgs.map((img) => (img.complete ? Promise.resolve() : new Promise<void>((r) => { img.addEventListener("load", () => r(), { once: true }); img.addEventListener("error", () => r(), { once: true }); })))),
    new Promise((r) => setTimeout(r, IMAGE_WAIT_MS)),
  ]);
  await Promise.all(imgs.map((img) => img.decode?.().catch(() => undefined)));
}

function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export default function BrochureView({ data, qrDataUrl, initialFormat, backHref, isPreview = false }: Props) {
  const [format, setFormat] = useState<BrochureFormat>(initialFormat);
  const [scale, setScale] = useState(0.5);
  const [error, setError] = useState<string | null>(null);
  const [canShareFiles, setCanShareFiles] = useState(false);
  const canvas = useRef<BrochureCanvasHandle>(null);
  const png = useSubmitLock(), jpg = useSubmitLock(), pdf = useSubmitLock(), share = useSubmitLock();
  const size = BROCHURE_FORMATS[format];

  // Fit the canvas to the window (on screen only; print and export use the real size).
  useEffect(() => {
    const fit = () => {
      const bar = document.querySelector<HTMLElement>(".bro-toolbar")?.offsetHeight ?? 0;
      const s = Math.min(1, (window.innerWidth - 24) / size.width, (window.innerHeight - bar - 32) / size.height);
      setScale(Math.max(0.2, s));
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [size.width, size.height]);

  useEffect(() => {
    try {
      const probe = new File([new Blob()], "x.png", { type: "image/png" });
      setCanShareFiles(typeof navigator.canShare === "function" && navigator.canShare({ files: [probe] }));
    } catch { setCanShareFiles(false); }
  }, []);

  const changeFormat = useCallback((f: BrochureFormat) => {
    setFormat(f);
    const url = new URL(window.location.href);
    url.searchParams.set("format", f);
    window.history.replaceState(null, "", url);
  }, []);

  const render = useCallback(async (kind: Kind): Promise<Blob> => {
    const el = canvas.current?.element;
    if (!el) throw new Error("The brochure isn't ready yet.");
    await waitForAssets(el);
    canvas.current?.refit();
    const { domToBlob } = await import("modern-screenshot");
    return domToBlob(el, {
      width: size.width, height: size.height, scale: format === "a4" ? A4_EXPORT_SCALE : 1,
      type: kind === "png" ? "image/png" : "image/jpeg", quality: 0.92,
      timeout: IMAGE_WAIT_MS,
    });
  }, [format, size.width, size.height]);

  const download = (kind: Kind) => {
    setError(null);
    (kind === "png" ? png : jpg).run(async () => {
      const blob = await render(kind);
      saveBlob(blob, `${data.fileBase}-${format}.${kind}`);
    }, { release: "always" }).catch((e: Error) => setError(`Couldn't create the image: ${e.message}`));
  };

  const shareImage = () => {
    setError(null);
    share.run(async () => {
      const blob = await render("jpg");
      const file = new File([blob], `${data.fileBase}-${format}.jpg`, { type: "image/jpeg" });
      try { await navigator.share({ files: [file], title: data.title, text: data.shareUrl }); }
      catch (e) { if ((e as Error).name !== "AbortError") throw e; }
    }, { release: "always" }).catch((e: Error) => setError(`Couldn't share: ${e.message}`));
  };

  const savePdf = () => {
    setError(null);
    pdf.run(async () => {
      if (format !== "a4") changeFormat("a4");
      // let React render the A4 canvas and fit it before the print dialog snapshots the page
      await new Promise((r) => setTimeout(r, 150));
      const el = canvas.current?.element;
      if (el) { await waitForAssets(el); canvas.current?.refit(); }
      const prevTitle = document.title;
      document.title = data.fileBase; // default file name in "Save as PDF"
      window.addEventListener("afterprint", () => { document.title = prevTitle; }, { once: true });
      window.print();
    }, { release: "always" }).catch((e: Error) => setError(e.message));
  };

  const waShare = `https://wa.me/?text=${encodeURIComponent(`${data.title} — ${data.nights}N/${data.days}D with Apexora Holidays\n${data.shareUrl}`)}`;
  const extra = (cls: string) => (
    <>
      <button type="button" onClick={() => download("jpg")} disabled={jpg.isLocked} aria-busy={jpg.isPending} className={`${btn} ${cls} border border-gold2/50 text-gold2`}>
        {jpg.isPending && <Spinner />}{jpg.isPending ? "Creating…" : "Download JPG"}</button>
      <button type="button" onClick={savePdf} disabled={pdf.isLocked} aria-busy={pdf.isPending} className={`${btn} ${cls} border border-gold2/50 text-gold2`}>
        {pdf.isPending && <Spinner />}Save as PDF</button>
    </>
  );
  const btn = "inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 text-[13px] font-bold disabled:cursor-not-allowed disabled:opacity-70";

  return (
    <div className="bro-page" data-format={format}>
      <div className="bro-toolbar sticky top-0 z-50 border-b border-gold/30 bg-night/95 text-ivory backdrop-blur">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
          {!isPreview && <a href={backHref} className="text-[13px] text-gold2 hover:underline">← Back</a>}
          <div role="radiogroup" aria-label="Brochure size" className="flex rounded-full border border-gold2/30 p-0.5">
            {(Object.keys(BROCHURE_FORMATS) as BrochureFormat[]).map((f) => (
              <button key={f} type="button" role="radio" aria-checked={format === f} onClick={() => changeFormat(f)}
                className={`min-h-[44px] rounded-full px-3 text-[12px] font-bold ${format === f ? "bg-gold text-night" : "text-ivory/80 hover:text-ivory"}`}>
                {BROCHURE_FORMATS[f].label}
              </button>
            ))}
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {/* Phones: sharing the image is the main job, so it comes first and gold. */}
            {canShareFiles && !isPreview && (
              <button type="button" onClick={shareImage} disabled={share.isLocked} aria-busy={share.isPending} className={`${btn} bg-gold text-night`}>
                {share.isPending && <Spinner />}{share.isPending ? "Creating…" : "Share image"}</button>
            )}
            <button type="button" onClick={() => download("png")} disabled={png.isLocked} aria-busy={png.isPending}
              className={`${btn} ${canShareFiles && !isPreview ? "border border-gold2/50 text-gold2" : "bg-gold text-night"}`}>
              {png.isPending && <Spinner />}{png.isPending ? "Creating…" : "Download image (PNG)"}</button>
            {extra("hidden sm:inline-flex")}
            <details className="relative sm:hidden">
              <summary className={`${btn} cursor-pointer list-none border border-gold2/50 text-gold2`}>More</summary>
              <div className="absolute right-0 z-10 mt-2 grid min-w-[200px] gap-2 rounded-2xl bg-night p-3 shadow-xl ring-1 ring-gold2/30">{extra("flex w-full justify-center")}</div>
            </details>
            {!isPreview && <a href={waShare} target="_blank" rel="noopener noreferrer" className={`${btn} bg-[#25D366] text-white`}>Share on WhatsApp</a>}
          </div>
        </div>
        <p aria-live="polite" className="px-4 pb-2 text-center text-[12px] text-soft empty:hidden">
          {error ?? (format === "a4" ? "Save as PDF: in the print window choose “Save as PDF” and turn on “Background graphics”." : "")}
        </p>
      </div>

      <div className="bro-stage">
        <div className="bro-frame" style={{ width: size.width * scale, height: size.height * scale, ["--s" as string]: scale }}>
          <div className="bro-scaler">
            <BrochureCanvas ref={canvas} key={format} data={data} format={format} qrDataUrl={qrDataUrl} />
          </div>
        </div>
      </div>
    </div>
  );
}
