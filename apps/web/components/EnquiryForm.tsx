"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { postJSON, utm } from "@/lib/client-api";

type Props = {
  source?: "website_form" | "package_pdf" | "callback";
  selection?: Record<string, unknown> | null;
  destinationSlug?: string;
  compact?: boolean;
  submitLabel?: string;
  onDone?: (r: EnquiryResult) => void;
};
export type EnquiryResult = { lead_code: string; quote_token?: string | null; whatsapp_url: string; pdf_url?: string | null };

const BUDGETS = ["Under ₹50k", "₹50k–1L", "₹1–2L", "₹2–3L", "₹3–5L", "₹5L+"];

export default function EnquiryForm({ source = "website_form", selection = null, destinationSlug, compact, submitLabel, onDone }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setError(null);
    try {
      const r = await postJSON<EnquiryResult>("/public/enquiries", {
        name: f.get("name"), phone: f.get("phone"), email: f.get("email") || null, city: f.get("city") || null,
        travel_month: f.get("travel_month") || null, budget_band: f.get("budget") || null, message: f.get("message") || null,
        consent: f.get("consent") === "on", website: f.get("website") || null, source, selection,
        destination_slug: destinationSlug, ...utm(),
      });
      if (onDone) onDone(r);
      else router.push(r.quote_token ? `/thank-you/${r.quote_token}` : `/thank-you?ref=${encodeURIComponent(r.lead_code)}&wa=${encodeURIComponent(r.whatsapp_url)}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const field = "w-full rounded-xl border border-line bg-white px-4 py-3 text-[15px] outline-none transition focus:border-gold focus:ring-2 focus:ring-gold/25";
  return (
    <form onSubmit={submit} className="grid gap-3" noValidate={false}>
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
      <button disabled={busy} className="btn btn-dark mt-1 w-full disabled:opacity-60">{busy ? "Sending…" : submitLabel ?? "Get my personalised itinerary"}</button>
    </form>
  );
}
