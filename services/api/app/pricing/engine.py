"""Authoritative price calculation. Pure functions — no DB, no FastAPI — so they are easy to test and the
web/ERP preview in packages/shared/pricing.ts mirrors exactly the same rules.

Rules
- Base price per adult (twin sharing) depends on hotel class (3/4/5).
- Children by age at travel: <2 infant, 2–5 child without bed, 6–11 child with bed, 12+ counts as adult.
  Missing child prices fall back: with-bed -> adult price, without-bed -> with-bed price, infant -> 0.
- Default-selected options are already inside the base price. Choosing a non-default option adds its price;
  removing a default option subtracts its price. In an either/or group exactly one option is chosen,
  so a swap costs (new - default).
- Single supplement per single room.
- Departure price delta (airline-style ladder) per paying person (adults + children with/without bed).
- Market price total shown struck-through; savings = market - selling (base only).
- GST % (configurable, default 0 until confirmed with a CA) on subtotal; TCS 2% on international packages
  (shown separately, adjustable in ITR).
"""
from dataclasses import dataclass, field

INFANT_MAX = 1
CHILD_NO_BED_MAX = 5
CHILD_MAX = 11


@dataclass
class PriceRow:
    hotel_class: int
    market: int
    selling: int
    child_with_bed: int | None = None
    child_without_bed: int | None = None
    infant: int | None = None
    single_supplement: int | None = None


@dataclass
class OptionRow:
    key: str
    label: str
    price_adult: int
    price_child: int | None
    default_selected: bool
    group_key: str | None = None


@dataclass
class Selection:
    hotel_class: int
    adults: int = 2
    child_ages: list[int] = field(default_factory=list)
    single_rooms: int = 0
    options: list[str] | None = None  # None = package defaults
    departure_delta: int = 0


@dataclass
class TaxConfig:
    gst_percent: float = 0.0
    tcs_percent: float = 2.0
    is_international: bool = True


class PricingError(ValueError):
    pass


def resolve_options(options: list[OptionRow], chosen: list[str] | None) -> set[str]:
    """Return the effective set of selected option keys, enforcing either/or groups."""
    by_key = {o.key: o for o in options}
    if chosen is None:
        selected = {o.key for o in options if o.default_selected}
    else:
        unknown = [k for k in chosen if k not in by_key]
        if unknown:
            raise PricingError(f"Unknown options: {', '.join(unknown)}")
        selected = set(chosen)
    # either/or groups: keep at most one; if none chosen keep the group's default
    groups: dict[str, list[OptionRow]] = {}
    for o in options:
        if o.group_key:
            groups.setdefault(o.group_key, []).append(o)
    for gkey, members in groups.items():
        picked = [m.key for m in members if m.key in selected]
        if len(picked) > 1:
            raise PricingError(f"Choose only one option in group '{gkey}'")
        if not picked:
            default = next((m for m in members if m.default_selected), None)
            if default:
                selected.add(default.key)
    return selected


def classify_children(child_ages: list[int]) -> tuple[int, int, int, int]:
    """-> (extra_adults, with_bed, without_bed, infants)"""
    extra_adults = with_bed = without_bed = infants = 0
    for age in child_ages:
        if age < 0 or age > 17:
            raise PricingError("Child age must be between 0 and 17")
        if age <= INFANT_MAX:
            infants += 1
        elif age <= CHILD_NO_BED_MAX:
            without_bed += 1
        elif age <= CHILD_MAX:
            with_bed += 1
        else:
            extra_adults += 1
    return extra_adults, with_bed, without_bed, infants


def calculate(prices: list[PriceRow], options: list[OptionRow], sel: Selection, tax: TaxConfig) -> dict:
    row = next((p for p in prices if p.hotel_class == sel.hotel_class), None)
    if row is None:
        raise PricingError(f"No price for {sel.hotel_class}-star hotels")
    if sel.adults < 1:
        raise PricingError("At least one adult is required")
    if sel.adults + len(sel.child_ages) > 20:
        raise PricingError("For groups larger than 20, please contact us")

    extra_adults, with_bed, without_bed, infants = classify_children(sel.child_ages)
    adults = sel.adults + extra_adults
    p_with_bed = row.child_with_bed if row.child_with_bed is not None else row.selling
    p_without_bed = row.child_without_bed if row.child_without_bed is not None else p_with_bed
    p_infant = row.infant or 0

    lines: list[dict] = []

    def add(label: str, qty: int, unit: int, kind: str = "base"):
        if qty and unit is not None:
            lines.append({"label": label, "qty": qty, "unit_paise": unit, "amount_paise": qty * unit, "kind": kind})

    add(f"Adult, twin sharing ({row.hotel_class}★)", adults, row.selling)
    add("Child 6–11 yrs (with bed)", with_bed, p_with_bed)
    add("Child 2–5 yrs (without bed)", without_bed, p_without_bed)
    add("Infant under 2", infants, p_infant)
    if sel.single_rooms:
        if row.single_supplement is None:
            raise PricingError("Single rooms are not available for this package")
        add("Single room supplement", sel.single_rooms, row.single_supplement, "supplement")

    paying_children = with_bed + without_bed
    selected = resolve_options(options, sel.options)
    for o in options:
        is_sel = o.key in selected
        child_unit = o.price_child if o.price_child is not None else o.price_adult
        if is_sel and not o.default_selected:
            add(f"Add: {o.label} (adult)", adults, o.price_adult, "option")
            add(f"Add: {o.label} (child)", paying_children, child_unit, "option")
        elif not is_sel and o.default_selected:
            add(f"Removed: {o.label} (adult)", adults, -o.price_adult, "option")
            add(f"Removed: {o.label} (child)", paying_children, -child_unit, "option")

    if sel.departure_delta:
        add("Departure date adjustment", adults + paying_children, sel.departure_delta, "departure")

    subtotal = sum(l["amount_paise"] for l in lines)
    market_total = adults * row.market + with_bed * max(p_with_bed, 0) + without_bed * max(p_without_bed, 0) + infants * p_infant
    base_selling = adults * row.selling + with_bed * p_with_bed + without_bed * p_without_bed + infants * p_infant
    savings = max(market_total - base_selling, 0)
    gst = round(subtotal * tax.gst_percent / 100)
    tcs = round((subtotal + gst) * tax.tcs_percent / 100) if tax.is_international else 0
    total = subtotal + gst + tcs
    travellers = adults + with_bed + without_bed + infants
    return {
        "hotel_class": row.hotel_class,
        "travellers": {"adults": adults, "children_with_bed": with_bed, "children_without_bed": without_bed, "infants": infants},
        "selected_options": sorted(selected),
        "lines": lines,
        "market_total_paise": market_total,
        "savings_paise": savings,
        "subtotal_paise": subtotal,
        "gst_percent": tax.gst_percent,
        "gst_paise": gst,
        "tcs_percent": tax.tcs_percent if tax.is_international else 0,
        "tcs_paise": tcs,
        "total_paise": total,
        "per_person_paise": round(subtotal / max(adults + paying_children, 1)),
        "starting_price_paise": row.selling,
        "market_price_paise": row.market,
        "travellers_count": travellers,
    }
