export const SUPPLIER_TYPES = [
  { value: "dmc", label: "DMC / land partner" }, { value: "hotel", label: "Hotel" }, { value: "airline", label: "Airline / flights" },
  { value: "transport", label: "Transport" }, { value: "visa", label: "Visa agent" }, { value: "activity", label: "Activities" }, { value: "other", label: "Other" },
];
export const supplierTypeLabel = (t: string) => SUPPLIER_TYPES.find((x) => x.value === t)?.label ?? t;

/** Services Ankita usually asks rates for — one tap fills the field. */
export const SERVICE_PRESETS = ["Land package", "Hotels", "Flights", "Transfers", "Visa", "Sightseeing"];
export const CURRENCIES = ["INR", "USD", "EUR", "GBP", "AED", "THB", "SGD", "MYR", "IDR", "AUD", "NZD", "CHF", "JPY", "LKR", "NPR", "VND"];

/** wa.me link; Indian 10-digit numbers get the 91 country code. */
export function waLink(phone: string | null | undefined, text: string) {
  let d = (phone ?? "").replace(/\D/g, "");
  if (d.length === 10) d = `91${d}`;
  return `https://wa.me/${d}?text=${encodeURIComponent(text)}`;
}

export const SQ_STATUS: Record<string, { label: string; cls: string }> = {
  requested: { label: "Waiting for rate", cls: "bg-amber-50 text-amber-800" }, received: { label: "Rate received", cls: "bg-blue-50 text-blue-700" },
  selected: { label: "Chosen", cls: "bg-green-50 text-green-700" }, rejected: { label: "Not chosen", cls: "bg-zinc-100 text-zinc-600" },
};

/** Minor units (x100) ⇄ the amount a person types. */
export const minorToAmount = (m: number | null | undefined) => (m == null ? "" : String(m / 100));
export const amountToMinor = (v: string) => (v.trim() === "" ? null : Math.round(Number(v) * 100));
export function fmtMoney(minor: number | null | undefined, currency: string) {
  if (minor == null) return "—";
  try { return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", { style: "currency", currency, maximumFractionDigits: 2 }).format(minor / 100); }
  catch { return `${currency} ${(minor / 100).toLocaleString("en-IN")}`; }
}
