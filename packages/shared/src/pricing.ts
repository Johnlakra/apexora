/** Client-side PREVIEW of services/api/app/pricing/engine.py. The API's /public/price-quote is authoritative. */
export type PriceRow = {
  hotel_class: number; market_price_paise: number; selling_price_paise: number;
  child_with_bed_paise?: number | null; child_without_bed_paise?: number | null; infant_paise?: number | null;
  single_supplement_paise?: number | null;
};
export type OptionRow = {
  key: string; label: string; price_adult_paise: number; price_child_paise?: number | null;
  default_selected: boolean; group_key?: string | null;
};
export type SelectionPreview = { hotel_class: number; adults: number; child_ages: number[]; single_rooms?: number; options?: string[] | null };

export function resolveOptions(options: OptionRow[], chosen?: string[] | null): Set<string> {
  const selected = new Set(chosen ?? options.filter((o) => o.default_selected).map((o) => o.key));
  const groups = new Map<string, OptionRow[]>();
  options.forEach((o) => { if (o.group_key) groups.set(o.group_key, [...(groups.get(o.group_key) ?? []), o]); });
  groups.forEach((members) => {
    if (!members.some((m) => selected.has(m.key))) {
      const d = members.find((m) => m.default_selected);
      if (d) selected.add(d.key);
    }
  });
  return selected;
}

export function previewTotal(prices: PriceRow[], options: OptionRow[], sel: SelectionPreview): number | null {
  const row = prices.find((p) => p.hotel_class === sel.hotel_class);
  if (!row) return null;
  let adults = sel.adults, withBed = 0, withoutBed = 0, infants = 0;
  for (const a of sel.child_ages) {
    if (a <= 1) infants++; else if (a <= 5) withoutBed++; else if (a <= 11) withBed++; else adults++;
  }
  const pWith = row.child_with_bed_paise ?? row.selling_price_paise;
  const pWithout = row.child_without_bed_paise ?? pWith;
  let total = adults * row.selling_price_paise + withBed * pWith + withoutBed * pWithout + infants * (row.infant_paise ?? 0);
  total += (sel.single_rooms ?? 0) * (row.single_supplement_paise ?? 0);
  const paying = withBed + withoutBed;
  const selected = resolveOptions(options, sel.options);
  for (const o of options) {
    const child = o.price_child_paise ?? o.price_adult_paise;
    const isSel = selected.has(o.key);
    if (isSel && !o.default_selected) total += adults * o.price_adult_paise + paying * child;
    if (!isSel && o.default_selected) total -= adults * o.price_adult_paise + paying * child;
  }
  return total;
}
