"use client";
import { useCallback, useEffect, useRef } from "react";
import Image from "@/components/CmsImage";
import { lockScroll, trapTab, unlockScroll } from "@/lib/scrollLock";

export type LightboxPhoto = { url: string; caption?: string | null };
type Props = { photos: LightboxPhoto[]; index: number | null; onIndex: (i: number | null) => void; label?: string };

const SWIPE_PX = 50;

/**
 * Full-screen photo viewer. Keyboard (anywhere on the page while open): ← / → move, Esc closes,
 * Tab stays inside. Touch: swipe. Page scroll (incl. Lenis) is paused; focus returns to the opener.
 */
export default function Lightbox({ photos, index, onIndex, label = "Photo viewer" }: Props) {
  const dialog = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const startX = useRef<number | null>(null);
  const open = index !== null && photos.length > 0;
  const count = photos.length;

  const go = useCallback((d: number) => { if (index !== null) onIndex((index + d + count) % count); }, [index, count, onIndex]);
  const close = useCallback(() => onIndex(null), [onIndex]);

  // open/close side effects: scroll lock, initial focus, focus restore
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    lockScroll();
    closeBtn.current?.focus();
    return () => { unlockScroll(); opener?.focus?.(); };
  }, [open]);

  // keyboard: document-level so it works wherever focus is
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); close(); }
      else if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
      else if (dialog.current) trapTab(e, dialog.current);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, go, close]);

  if (!open || index === null) return null;
  const photo = photos[index];

  return (
    <div ref={dialog} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}
      className="fixed inset-0 z-[90] grid grid-rows-[auto_1fr_auto] bg-night/95 text-ivory outline-none backdrop-blur"
      onPointerDown={(e) => { startX.current = e.clientX; }}
      onPointerUp={(e) => {
        if (startX.current === null) return;
        const dx = e.clientX - startX.current; startX.current = null;
        if (Math.abs(dx) > SWIPE_PX && count > 1) go(dx < 0 ? 1 : -1);
      }}>
      <div className="flex items-center justify-between px-4 py-3">
        <p className="text-[13px] text-soft" aria-live="polite">{index + 1} / {count}</p>
        <button ref={closeBtn} type="button" onClick={close} aria-label="Close photo viewer"
          className="grid h-11 w-11 place-items-center rounded-full border border-gold2/40 text-2xl leading-none hover:bg-white/10">×</button>
      </div>
      {/* Clicking the photo keeps focus inside the dialog; clicking the dark area around it closes. */}
      <div className="relative mx-3 min-h-0" onClick={(e) => { if (e.target === e.currentTarget) close(); else dialog.current?.focus(); }}>
        <Image key={photo.url} src={photo.url} alt={photo.caption || "Traveller photo"} fill sizes="100vw" className="object-contain" />
      </div>
      <div className="flex items-center justify-between gap-3 px-4 py-4">
        <button type="button" onClick={() => go(-1)} disabled={count < 2} aria-label="Previous photo"
          className="grid h-11 w-11 place-items-center rounded-full border border-gold2/40 hover:bg-white/10 disabled:opacity-30">←</button>
        <p className="line-clamp-2 flex-1 text-center text-[14px] text-ivory/85">{photo.caption}</p>
        <button type="button" onClick={() => go(1)} disabled={count < 2} aria-label="Next photo"
          className="grid h-11 w-11 place-items-center rounded-full border border-gold2/40 hover:bg-white/10 disabled:opacity-30">→</button>
      </div>
    </div>
  );
}
