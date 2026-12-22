"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, postJSON, utm } from "@/lib/client-api";
import { useIdempotencyKey, useSubmitLock } from "@/lib/useSubmitLock";
import SubmitButton from "@/components/ui/SubmitButton";

type Props = {
  source?: "website_form" | "package_pdf" | "callback";
  selection?: Record<string, unknown> | null;
  destinationSlug?: string;
  compact?: boolean;
  submitLabel?: string;
  onDone?: (r: EnquiryResult) => void;
  /** Lift the lock and key into the parent when the form lives in a modal that can be closed and reopened:
   *  the parent then blocks closing while sending, and a reopened form reuses the same key until success. */
  lock?: ReturnType<typeof useSubmitLock>;
  getIdempotencyKey?: () => string;
};
export type EnquiryResult = { lead_code: string; quote_token?: string | null; whatsapp_url: string; pdf_url?: string | null };

// 409 = the API is still processing the first request with this Idempotency-Key: wait and ask again.
const BUSY_RETRY_MS = 2000;
const BUSY_RETRIES = 5;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function postEnquiry(body: Record<string, unknown>, key: string): Promise<EnquiryResult> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await postJSON<EnquiryResult>("/public/enquiries", { ...body, client_ref: key }, { headers: { "Idempotency-Key": key } });
    } catch (err) {
      if (!(err instanceof ApiError) || err.status !== 409 || attempt >= BUSY_RETRIES) throw err;
      await wait(BUSY_RETRY_MS);
    }
  }
}

const BUDGETS = ["Under ₹50k", "₹50k–1L", "₹1–2L", "₹2–3L", "₹3–5L", "₹5L+"];

export default function EnquiryForm({ source = "website_form", selection = null, destinationSlug, compact, submitLabel, onDone, lock: outerLock, getIdempotencyKey }: Props) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [nextHref, setNextHref] = useState<string | null>(null);
  const ownLock = useSubmitLock();
  const ownKey = useIdempotencyKey();
  const lock = outerLock ?? ownLock;
  const idempotencyKey = getIdempotencyKey ?? ownKey;

  // The lock is taken synchronously, so a double click / double tap sends one request. It is released
  // only on error; after success the button stays disabled while the thank-you page loads. The same
  // Idempotency-Key is sent on every attempt from this form, so the API returns the first lead for repeats.
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setError(null);
    try {
      await lock.run(async () => {
        const r = await postEnquiry({
          name: f.get("name"), phone: f.get("phone"), email: f.get("email") || null, city: f.get("city") || null,
          travel_month: f.get("travel_month") || null, budget_band: f.get("budget") || null, message: f.get("message") || null,
          consent: f.get("consent") === "on", website: f.get("website") || null, source, selection,
          destination_slug: destinationSlug, ...utm(),
        }, idempotencyKey());
        if (onDone) { onDone(r); return; }
        const href = r.quote_token ? `/thank-you/${r.quote_token}` : `/thank-you?ref=${encodeURIComponent(r.lead_code)}&wa=${encodeURIComponent(r.whatsapp_url)}`;
        setNextHref(href);
        router.push(href);
      });
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const field = "w-full rounded-xl border border-line bg-white px-4 py-3 text-[15px] outline-none transition focus:border-gold focus:ring-2 focus:ring-gold/25";
  return (
    <form onSubmit={submit} className="grid gap-3" aria-busy={lock.isPending}>
      <div className={`grid gap-3 ${compact ? "" : "sm:grid-cols-2"}`}>
        <label className="grid gap-1 text-[13px] font-bold text-muted">Full name<input name="name" required minLength={2} autoComplete="name" className={field} /></label>
        <label className="grid gap-1 text-[13px] font-bold text-muted">Mobile (WhatsApp)<input name="phone" required inputMode="tel" autoComplete="tel" placeholder="+91" className={field} /></label>
        <label className="grid gap-1 text-[13px] font-bold text-muted">Email<input name="email" type="email" autoComplete="email" className={field} /></label>
        <label className="grid gap-1 text-[13px] font-bold text-muted">City<input name="city" autoComplete="address-level2" className={field} /></label>
        {!compact && <>
          <label className="grid gap-1 text-[13px] font-bold text-muted">Travel month<input name="travel_month" type="month" className={field} /></label>
          <label className="grid gap-1 text-[13px] font-bold text-muted">Budget per person
            <select name="budget" className={field} defaultValue=""><option value="">Select</option>{BUDGETS.map((b) => <option key={b}>{b}</option>)}</select></label>
        </>}
      </div>
      {!compact && <label className="grid gap-1 text-[13px] font-bold text-muted">Anything we should know?<textarea name="message" rows={3} className={field} /></label>}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      <label className="flex items-start gap-2 text-[13px] text-muted"><input type="checkbox" name="consent" defaultChecked className="mt-1 accent-[var(--color-gold)]" />
        I agree to be contacted by Apexora on call, WhatsApp or email about my trip.</label>
      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-[14px] text-red-700">{error}</p>}
      <div className="mt-1">
        <SubmitButton state={lock.state} isSlow={lock.isSlow} label={submitLabel ?? "Get my personalised itinerary"}
          doneLabel={onDone ? "Done — thank you!" : "Done — opening your itinerary…"} />
        {nextHref && <p className="mt-1 text-center text-[13px] text-muted">Not opening? <a href={nextHref} className="font-bold text-navy underline underline-offset-4">Continue</a></p>}
      </div>
    </form>
  );
}
