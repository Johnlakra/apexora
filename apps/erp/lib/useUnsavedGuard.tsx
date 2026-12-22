"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Dialog } from "@/components/ui";

/**
 * One page at a time may block navigation (the screen with unsaved edits). Programmatic navigations elsewhere in the
 * app (toast "Open lead", reminder links…) go through `guardedPush` so they respect it too.
 */
type Blocker = (go: () => void) => void;
let blocker: Blocker | null = null;
export function guardedPush(router: { push: (href: string) => void }, href: string) {
  const go = () => router.push(href);
  if (blocker) blocker(go); else go();
}

/** Marks our extra "Back catcher" history entry. The value is a per-editor id so a stale entry is never mistaken for ours. */
const SENTINEL_KEY = "__apxUnsaved";
/** If the browser never reports the Back we triggered ourselves, carry on after this long. */
const RELEASE_TIMEOUT_MS = 800;

/**
 * Browser Back protection. While the form is dirty we push one extra history entry (same URL, Next's own state copied
 * so its router still recognises it). Back then only pops that entry: we catch the `popstate`, ask, and either put the
 * entry back (Stay) or go back for real (Leave). When the form becomes clean the entry is popped again, so Back works
 * normally afterwards — never a double Back. Next's router sees a traversal to the same URL, which changes nothing.
 */
function useBackGuard(dirty: boolean, ask: (go: () => void) => void, pendingOpen: boolean) {
  const id = useRef(`${Date.now()}-${Math.random()}`);
  const onSentinel = useRef(false);
  const leaving = useRef(false);
  const releasing = useRef<null | { promise: Promise<void>; done: () => void }>(null);
  const askRef = useRef(ask);
  askRef.current = ask;

  /** Pops our entry if we're sitting on it; resolves once the browser has done so. Safe to call any number of times. */
  const release = useCallback((): Promise<void> => {
    if (releasing.current) return releasing.current.promise;
    if (!onSentinel.current) return Promise.resolve();
    let done = () => {};
    const promise = new Promise<void>((resolve) => {
      const timer = setTimeout(() => done(), RELEASE_TIMEOUT_MS);
      done = () => { clearTimeout(timer); onSentinel.current = false; releasing.current = null; resolve(); };
    });
    releasing.current = { promise, done };
    window.history.back();
    return promise;
  }, []);

  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      if (releasing.current) { releasing.current.done(); return; }
      if (e.state?.[SENTINEL_KEY] === id.current) { onSentinel.current = true; return; } // Forward onto our entry again
      if (!onSentinel.current) return; // some other traversal — not ours to judge
      onSentinel.current = false; // the user pressed Back off our entry; the page is unchanged underneath
      if (leaving.current) return;
      askRef.current(() => { leaving.current = true; window.history.back(); });
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Put the entry in place whenever the form is dirty and nobody is being asked (first edit, or after "Stay")
  useEffect(() => {
    if (!dirty) { leaving.current = false; void release(); return; }
    if (pendingOpen || onSentinel.current || leaving.current || releasing.current) return;
    window.history.pushState({ ...window.history.state, [SENTINEL_KEY]: id.current }, "", window.location.href);
    onSentinel.current = true;
  }, [dirty, pendingOpen, release]);

  const markLeaving = useCallback(() => { leaving.current = true; }, []);
  return { release, markLeaving };
}

/**
 * Guards unsaved edits against every way of leaving: reload/tab close (browser prompt), in-app links (capture-phase
 * click on a[href]), `guardedPush` and the browser Back button. Shows "Leave without saving?" with Save & leave / Leave / Stay.
 * Returns `confirmLeave(go)` for the page's own programmatic navigations, the dialog element to render, and
 * `release()` — await it before navigating away right after a save (it removes the Back catcher first, so the new
 * page doesn't need two Backs).
 */
export function useUnsavedGuard(dirty: boolean, onSave?: () => Promise<boolean>) {
  const router = useRouter();
  const [pending, setPending] = useState<null | (() => void)>(null);
  const [saving, setSaving] = useState(false);
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;

  const confirmLeave = useCallback((go: () => void) => { if (dirtyRef.current) setPending(() => go); else go(); }, []);
  const back = useBackGuard(dirty, confirmLeave, !!pending);

  useEffect(() => {
    blocker = (go) => confirmLeave(go);
    return () => { blocker = null; };
  }, [confirmLeave]);

  useEffect(() => {
    const unload = (e: BeforeUnloadEvent) => { if (dirtyRef.current) e.preventDefault(); };
    const click = (e: MouseEvent) => {
      if (!dirtyRef.current || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || (url.pathname === location.pathname && url.search === location.search)) return;
      e.preventDefault(); e.stopPropagation();
      setPending(() => () => router.push(url.pathname + url.search + url.hash));
    };
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", click, true);
    return () => { window.removeEventListener("beforeunload", unload); document.removeEventListener("click", click, true); };
  }, [router]);

  const leave = async () => {
    const go = pending;
    dirtyRef.current = false;
    back.markLeaving();
    setPending(null);
    await back.release(); // drop the Back catcher first so it doesn't linger behind the next page
    go?.();
  };
  const dialog = (
    <Dialog open={!!pending} onClose={() => !saving && setPending(null)} title="Leave without saving?">
      <p className="text-[14px]">You have changes that aren&apos;t saved yet.</p>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button variant="outline" data-autofocus disabled={saving} onClick={() => setPending(null)}>Stay</Button>
        <Button variant="destructive" disabled={saving} onClick={leave}>Leave</Button>
        {onSave && <Button loading={saving} onClick={async () => {
          setSaving(true);
          try { if (await onSave()) await leave(); } finally { setSaving(false); }
        }}>Save &amp; leave</Button>}
      </div>
    </Dialog>
  );
  return { confirmLeave, dialog, release: back.release };
}
