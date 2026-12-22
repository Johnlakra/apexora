"use client";
import { useCallback, useEffect, useRef, useState } from "react";

/** After this long in "pending" we tell the visitor the server may be waking up (Render free cold start). */
export const SLOW_AFTER_MS = 4000;

export type SubmitState = "idle" | "pending" | "done";

type RunOptions = {
  /** "error" (default): stay locked after success — the page is about to navigate away.
   *  "always": unlock after success too — for repeatable actions such as downloads. */
  release?: "error" | "always";
};

/**
 * Guards a submit/action against double clicks and double taps.
 *
 * React state updates are asynchronous, so `disabled={busy}` alone lets a fast second click through
 * before the re-render. The ref is flipped synchronously on the first call, so any call that arrives
 * while it is set returns immediately without running the action.
 */
export function useSubmitLock(slowAfterMs = SLOW_AFTER_MS) {
  const lockRef = useRef(false);
  const [state, setState] = useState<SubmitState>("idle");
  const [isSlow, setIsSlow] = useState(false);

  useEffect(() => {
    if (state !== "pending") { setIsSlow(false); return; }
    const t = setTimeout(() => setIsSlow(true), slowAfterMs);
    return () => clearTimeout(t);
  }, [state, slowAfterMs]);

  const run = useCallback(async <T,>(action: () => Promise<T>, opts: RunOptions = {}): Promise<T | undefined> => {
    if (lockRef.current) return undefined;
    lockRef.current = true;
    setState("pending");
    try {
      const result = await action();
      if (opts.release === "always") {
        lockRef.current = false;
        setState("idle");
      } else {
        setState("done");
      }
      return result;
    } catch (err) {
      lockRef.current = false;
      setState("idle");
      throw err;
    }
  }, []);

  const reset = useCallback(() => { lockRef.current = false; setState("idle"); }, []);

  return { run, reset, state, isPending: state === "pending", isDone: state === "done", isLocked: state !== "idle", isSlow };
}

/** RFC 4122 v4 UUID; falls back to getRandomValues, then Math.random, for older browsers. */
export function newIdempotencyKey(): string {
  const c: Crypto | undefined = typeof globalThis !== "undefined" ? globalThis.crypto : undefined;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  const bytes = new Uint8Array(16);
  if (c && typeof c.getRandomValues === "function") c.getRandomValues(bytes);
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** One key per component mount, created lazily on first use (so it never differs between server and client renders). */
export function useIdempotencyKey(): () => string {
  const ref = useRef<string | null>(null);
  return useCallback(() => (ref.current ??= newIdempotencyKey()), []);
}
