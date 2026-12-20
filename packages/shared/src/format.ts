/** Indian-grouped rupees from paise: 42000000 -> "₹4,20,000" */
export function formatINR(paise: number | null | undefined, opts: { sign?: boolean } = {}): string {
  if (paise === null || paise === undefined || Number.isNaN(paise)) return "–";
  const r = Math.round(paise / 100);
  const s = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Math.abs(r));
  return `${r < 0 ? "−" : opts.sign && r > 0 ? "+" : ""}₹${s}`;
}
export const rupeesToPaise = (r: number) => Math.round(r * 100);
export const paiseToRupees = (p: number) => Math.round(p) / 100;

export function nightsLabel(n: number) {
  return `${n} ${n === 1 ? "Night" : "Nights"}`;
}

export const STAGE_LABELS: Record<string, string> = {
  new: "New", contacted: "Contacted", qualified: "Qualified", quote_sent: "Quote sent", negotiation: "Negotiation",
  booking_requested: "Booking requested", won: "Won", lost: "Lost", on_hold: "On hold", future_trip: "Future trip",
};
export const SOURCE_LABELS: Record<string, string> = {
  website_form: "Website form", package_pdf: "Itinerary PDF", callback: "Callback", whatsapp: "WhatsApp",
  instagram: "Instagram", facebook: "Facebook", google_ads: "Google Ads", referral: "Referral", walk_in: "Walk-in",
  phone: "Phone", other: "Other",
};
