"use client";
// Page scroll lock for dialogs: stops Lenis smooth scroll (window.__lenis, set by components/Motion.tsx)
// and the native scrollbar. Counted, so nested dialogs don't unlock each other.
type LenisLike = { stop: () => void; start: () => void };
let locks = 0;
let prevOverflow = "";

export function lockScroll() {
  if (typeof window === "undefined") return;
  if (locks++ === 0) {
    prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    (window as unknown as { __lenis?: LenisLike }).__lenis?.stop();
  }
}

export function unlockScroll() {
  if (typeof window === "undefined" || locks === 0) return;
  if (--locks === 0) {
    document.documentElement.style.overflow = prevOverflow;
    (window as unknown as { __lenis?: LenisLike }).__lenis?.start();
  }
}

/** All keyboard-focusable elements inside a container, in DOM order. */
export function focusables(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(
    'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
  )).filter((el) => !el.hasAttribute("hidden") && el.offsetParent !== null);
}

/** Keeps Tab / Shift+Tab inside `root`. Call from a keydown handler. */
export function trapTab(e: KeyboardEvent, root: HTMLElement) {
  if (e.key !== "Tab") return;
  const f = focusables(root);
  if (!f.length) { e.preventDefault(); root.focus(); return; }
  const first = f[0], last = f[f.length - 1];
  const active = document.activeElement;
  if (e.shiftKey && (active === first || !root.contains(active))) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && (active === last || !root.contains(active))) { e.preventDefault(); first.focus(); }
}
