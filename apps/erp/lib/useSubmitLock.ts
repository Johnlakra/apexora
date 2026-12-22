"use client";
import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import { SLOW_MS, WAKING_TEXT } from "@/components/ui";

/** RFC 4122 v4 UUID; falls back to getRandomValues for older browsers (old Android WebViews lack randomUUID). */
export function newIdempotencyKey(): string {
  const c = globalThis.crypto;
  if (typeof c?.randomUUID === "function") return c.randomUUID();
  const b = new Uint8Array(16);
  c.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

type RunOptions<T> = {
  /** Toast shown on success (string or built from the result). */
  success?: string | ((r: T) => string);
  /** Prefix for the failure toast; `false` = caller handles the error itself (it is re-thrown). */
  error?: string | false;
  /** Stay locked after success — use when the page navigates away next (e.g. create → open the new record). */
  keepLocked?: boolean;
};

/**
 * R25 — no double saves. A synchronous ref lock (React state alone lets a fast double click through before the
 * re-render) + `pending` for the spinner + one Idempotency-Key per open form, sent on create POSTs so even a retried
 * request after a timeout creates nothing twice. The key is kept after a failure (a retry is the same request) and
 * renewed after a success or when `resetKey()` is called (e.g. when a dialog opens for a new item).
 */
export function useSubmitLock() {
  const lock = useRef(false);
  const keyRef = useRef<string | null>(null);
  const [pending, setPending] = useState(false);

  const key = useCallback(() => (keyRef.current ??= newIdempotencyKey()), []);
  const resetKey = useCallback(() => { keyRef.current = null; }, []);
  const unlock = useCallback(() => { lock.current = false; setPending(false); }, []);

  const run = useCallback(async <T,>(fn: (idempotencyKey: string) => Promise<T>, opts: RunOptions<T> = {}): Promise<T | undefined> => {
    if (lock.current) return undefined;
    lock.current = true;
    setPending(true);
    // Render's free instance sleeps; the first request after a while can take 30–60 s — say so instead of looking stuck
    let slowId: string | number | undefined;
    const slow = setTimeout(() => { slowId = toast.loading(WAKING_TEXT); }, SLOW_MS);
    const settle = () => { clearTimeout(slow); if (slowId !== undefined) toast.dismiss(slowId); };
    try {
      const r = await fn(key());
      settle();
      keyRef.current = null;
      if (opts.success) toast.success(typeof opts.success === "function" ? opts.success(r) : opts.success);
      if (!opts.keepLocked) unlock();
      return r;
    } catch (e) {
      settle();
      unlock();
      if (opts.error === false) throw e;
      const msg = (e as Error)?.message ?? "Something went wrong";
      toast.error(opts.error ? `${opts.error}: ${msg}` : msg);
      return undefined;
    }
  }, [key, unlock]);

  return { run, pending, key, resetKey, unlock };
}
