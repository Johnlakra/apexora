"use client";
import type { SubmitState } from "@/lib/useSubmitLock";

export function Spinner({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={`shrink-0 animate-spin ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

type Props = {
  state: SubmitState;
  isSlow?: boolean;
  label: string;
  pendingLabel?: string;
  doneLabel?: string;
  slowHint?: string;
  className?: string;
  type?: "submit" | "button";
  onClick?: () => void;
};

/**
 * Button that shows the whole life of a submit: idle → spinner "Sending…" → "Done — …".
 * It stays disabled after success (the page is navigating). A hint appears if the server is slow.
 */
export default function SubmitButton({
  state, isSlow = false, label, pendingLabel = "Sending…", doneLabel = "Done — opening your itinerary…",
  slowHint = "Still working — this can take up to a minute the first time. Please don't close the page.",
  className = "btn btn-dark w-full", type = "submit", onClick,
}: Props) {
  const busy = state !== "idle";
  return (
    <div className="grid gap-2">
      <button type={type} onClick={onClick} disabled={busy} aria-disabled={busy} aria-busy={state === "pending"}
        className={`${className} disabled:cursor-not-allowed disabled:opacity-80`}>
        {state === "pending" && <Spinner />}
        {state === "done" && <span aria-hidden="true">✓</span>}
        <span>{state === "pending" ? pendingLabel : state === "done" ? doneLabel : label}</span>
      </button>
      <p aria-live="polite" className="min-h-0 text-center text-[13px] leading-snug text-muted">
        {state === "pending" && isSlow ? slowHint : ""}
      </p>
    </div>
  );
}
