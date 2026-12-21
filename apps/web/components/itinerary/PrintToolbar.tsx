"use client";
import { useEffect, useRef, useState } from "react";

type Props = { filename: string; auto: boolean; backHref: string };

/** Waits until the document (map, fonts, images) is ready to print. */
async function waitUntilReady(maxMs = 15000) {
  const start = Date.now();
  while (!(window as any).__PRINT_READY__ && Date.now() - start < maxMs) {
    await new Promise((r) => setTimeout(r, 200));
  }
  try { await (document as any).fonts?.ready; } catch { /* ignore */ }
  const imgs = Array.from(document.images).filter((i) => !i.complete);
  await Promise.race([
    Promise.all(imgs.map((i) => new Promise((r) => { i.onload = i.onerror = r; }))),
    new Promise((r) => setTimeout(r, 5000)),
  ]);
}

/**
 * Screen-only bar on the print page. "Save as PDF" opens the browser's print dialog,
 * where the visitor picks "Save as PDF". With ?print=1 the dialog opens by itself.
 */
export default function PrintToolbar({ filename, auto, backHref }: Props) {
  const [state, setState] = useState<"preparing" | "ready">("preparing");
  const fired = useRef(false);

  useEffect(() => {
    document.title = filename; // becomes the default file name in "Save as PDF"
    let alive = true;
    waitUntilReady().then(() => {
      if (!alive) return;
      setState("ready");
      if (auto && !fired.current) {
        fired.current = true;
        setTimeout(() => window.print(), 300);
      }
    });
    return () => { alive = false; };
  }, [auto, filename]);

  return (
    <div className="print-toolbar sticky top-0 z-50 border-b border-gold/30 bg-night/95 text-ivory backdrop-blur print:hidden">
      <div className="mx-auto flex max-w-[210mm] flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="text-[13px] leading-snug">
          <p className="font-bold text-gold2">{state === "preparing" ? "Preparing your itinerary…" : "Your itinerary is ready"}</p>
          <p className="text-ivory/70">In the print window, choose <b className="text-ivory">Save as PDF</b> as the destination.</p>
        </div>
        <div className="flex gap-2">
          <a href={backHref} className="rounded-full border border-ivory/30 px-4 py-2 text-[13px] hover:border-gold2">Back</a>
          <button type="button" disabled={state === "preparing"} onClick={() => window.print()}
            className="rounded-full bg-gold px-5 py-2 text-[13px] font-bold text-night disabled:opacity-50">
            Save as PDF
          </button>
        </div>
      </div>
    </div>
  );
}
