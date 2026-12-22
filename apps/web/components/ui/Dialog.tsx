"use client";
import { useEffect, useRef } from "react";
import { focusables, lockScroll, trapTab, unlockScroll } from "@/lib/scrollLock";

type Props = {
  labelledBy: string;
  onClose: () => void;
  /** While true (e.g. a form is sending), Esc, the backdrop and × do nothing. */
  canClose?: boolean;
  children: React.ReactNode;
  className?: string;
};

/**
 * Modal dialog: focus moves in on open and back to the opener on close, Tab is trapped,
 * Esc / backdrop / × close it (unless `canClose` is false), page scroll (incl. Lenis) is locked.
 */
export default function Dialog({ labelledBy, onClose, canClose = true, children, className = "" }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose), canCloseRef = useRef(canClose);
  closeRef.current = onClose; canCloseRef.current = canClose;

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    lockScroll();
    const el = box.current;
    if (el) (focusables(el).find((f) => f.tagName === "INPUT") ?? el).focus();
    const onKey = (e: KeyboardEvent) => {
      if (!box.current) return;
      if (e.key === "Escape") { e.preventDefault(); if (canCloseRef.current) closeRef.current(); }
      else trapTab(e, box.current);
    };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); unlockScroll(); opener?.focus?.(); };
  }, []);

  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-night/70 p-4 backdrop-blur"
      onClick={(e) => { if (e.target === e.currentTarget && canClose) onClose(); }}>
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby={labelledBy} tabIndex={-1}
        className={`max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-[26px] bg-ivory p-7 outline-none ${className}`}>
        {children}
      </div>
    </div>
  );
}

export function CloseButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label="Close"
      title={disabled ? "Please wait — sending your request" : "Close"}
      className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-line text-[30px] leading-none text-muted hover:bg-sand disabled:cursor-not-allowed disabled:opacity-40">×</button>
  );
}
