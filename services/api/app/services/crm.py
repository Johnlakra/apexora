from datetime import date, datetime, timedelta, timezone
from urllib.parse import quote as urlquote

from fastapi import HTTPException
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import new_token, sha256
from app.core.utils import lead_code, normalize_phone
from app.models import Customer, Departure, Destination, Lead, LeadActivity, Package, Quote, User
from app.models.crm import LEAD_STAGES
from app.pricing.engine import PricingError, Selection, TaxConfig, calculate
from app.schemas.crm import SelectionIn
from app.services.catalogue import package_full, pricing_inputs, route_string
from app.services.settings_store import get_setting, set_setting


def now() -> datetime:
    return datetime.now(timezone.utc)


# ---------------- pricing & snapshot ----------------
def resolve_package(db: Session, sel: SelectionIn, *, published_only: bool) -> Package:
    q = select(Package)
    if sel.package_id:
        q = q.where(Package.id == sel.package_id)
    elif sel.package_slug:
        q = q.where(Package.slug == sel.package_slug)
    else:
        raise HTTPException(422, "package_slug or package_id is required")
    if published_only:  # website callers: private custom trips (R32) are never reachable by slug/id
        q = q.where(Package.status == "published", Package.visibility == "public")
    pkg = db.scalar(q)
    if pkg is None:
        raise HTTPException(404, "Package not found")
    return pkg


def price_selection(db: Session, pkg: Package, sel: SelectionIn) -> dict:
    delta = 0
    if sel.departure_id:
        dep = db.get(Departure, sel.departure_id)
        if dep is None or dep.package_id != pkg.id:
            raise HTTPException(422, "Invalid departure")
        if dep.status in ("sold_out", "closed"):
            raise HTTPException(422, "This departure is not available")
        delta = dep.price_delta_paise
    pricing = get_setting(db, "pricing")
    prices, options = pricing_inputs(pkg)
    try:
        return calculate(
            prices, options,
            Selection(hotel_class=sel.hotel_class, adults=sel.adults, child_ages=sel.child_ages,
                      single_rooms=sel.single_rooms, options=sel.options, departure_delta=delta),
            TaxConfig(gst_percent=float(pricing.get("gst_percent", 0)), tcs_percent=float(pricing.get("tcs_percent", 2)),
                      is_international=pkg.destination.is_international),
        )
    except PricingError as e:
        raise HTTPException(422, str(e))


def build_snapshot(pkg: Package, sel: SelectionIn, breakdown: dict, travel_date: date | None) -> dict:
    """Frozen, fully-resolved itinerary for the PDF — later package edits never change an issued quote."""
    full = package_full(pkg)
    selected = set(breakdown["selected_options"])
    options = [
        {"key": o.key, "label": o.label, "description": o.description, "category": o.category,
         "day_number": o.day_number, "stop_order": o.stop_order, "price_adult_paise": o.price_adult_paise,
         "selected": o.key in selected, "default_selected": o.default_selected, "group_key": o.group_key}
        for o in pkg.options
    ]
    stops = [
        {"order": s.order, "city": s.city, "country": s.country, "lat": s.lat, "lng": s.lng, "nights": s.nights,
         "image_url": s.image_url}
        for s in pkg.stops
    ]
    for o in pkg.options:
        if o.key in selected and o.adds_stop:
            stops.append({**o.adds_stop, "optional": True})
    hotels = [
        {"stop_order": h.stop_order, "name": h.name, "room_type": h.room_type, "board": h.board, "or_similar": h.or_similar}
        for h in pkg.hotels if h.hotel_class == sel.hotel_class
    ]
    days = [
        {"day_number": d.day_number, "stop_order": d.stop_order, "title": d.title, "description": d.description,
         "meal_b": d.meal_b, "meal_l": d.meal_l, "meal_d": d.meal_d, "meal_note": d.meal_note, "image_url": d.image_url,
         "options": [o for o in options if o["day_number"] == d.day_number and o["selected"]]}
        for d in pkg.itinerary
    ]
    return {
        "package": {k: full[k] for k in (
            "id", "title", "slug", "subtitle", "journey_intro", "nights", "days", "trip_type", "max_group_size",
            "vehicle", "flights_included", "flights_note", "tour_manager", "tips_note", "meals_summary", "diet_options",
            "visa_note", "joining_note", "highlights", "food_highlights", "what_to_expect", "accent", "hero_url",
            "destination_name", "is_international")},
        "route": route_string(pkg),
        "stops": stops,
        "days": days,
        "hotels": hotels,
        "hotel_class": sel.hotel_class,
        "inclusions": [{"stop_order": i.stop_order, "text": i.text} for i in pkg.inclusions],
        "exclusions": [e.text for e in pkg.exclusions],
        "options": options,
        "policies": full["policies"],
        "travel_date": travel_date.isoformat() if travel_date else None,
    }


def create_quote(db: Session, lead: Lead, pkg: Package, sel: SelectionIn, *, user_id: int | None,
                 notes: str | None = None, adjustment: int = 0, adjustment_label: str | None = None,
                 valid_days: int | None = None) -> tuple[Quote, str]:
    breakdown = price_selection(db, pkg, sel)
    if adjustment:
        breakdown["lines"].append({"label": adjustment_label or "Adjustment", "qty": 1, "unit_paise": adjustment,
                                   "amount_paise": adjustment, "kind": "adjustment"})
        breakdown["subtotal_paise"] += adjustment
        gst = round(breakdown["subtotal_paise"] * breakdown["gst_percent"] / 100)
        tcs = round((breakdown["subtotal_paise"] + gst) * breakdown["tcs_percent"] / 100)
        breakdown.update(gst_paise=gst, tcs_paise=tcs, total_paise=breakdown["subtotal_paise"] + gst + tcs)
    travel_date = sel.travel_date
    if sel.departure_id:
        dep = db.get(Departure, sel.departure_id)
        travel_date = dep.start_date if dep else travel_date
    version = (db.scalar(select(Quote.version).where(Quote.lead_id == lead.id).order_by(Quote.version.desc()).limit(1)) or 0) + 1
    token = new_token(24)
    days = valid_days or int(get_setting(db, "pricing").get("quote_valid_days", 7))
    q = Quote(
        number=f"{lead.code}-Q{version}", lead_id=lead.id, package_id=pkg.id, version=version, status="draft",
        selection=sel.model_dump(mode="json"), snapshot=build_snapshot(pkg, sel, breakdown, travel_date),
        price_breakdown=breakdown, total_paise=breakdown["total_paise"],
        valid_until=date.today() + timedelta(days=days), share_token_hash=sha256(token),
        notes=notes, created_by=user_id,
    )
    db.add(q)
    db.flush()
    return q, token


# ---------------- customers & leads ----------------
def find_or_create_customer(db: Session, *, name: str, phone: str | None, email: str | None, city: str | None) -> Customer:
    phone_n = normalize_phone(phone)
    conds = []
    if phone_n:
        conds.append(Customer.phone == phone_n)
    if email:
        conds.append(Customer.email == email.lower())
    cust = db.scalar(select(Customer).where(or_(*conds)).limit(1)) if conds else None
    if cust is None:
        cust = Customer(name=name, phone=phone_n, email=email.lower() if email else None, city=city)
        db.add(cust)
        db.flush()
    else:
        cust.name = cust.name or name
        cust.city = cust.city or city
        if email and not cust.email:
            cust.email = email.lower()
    return cust


def next_assignee(db: Session) -> int | None:
    cfg = get_setting(db, "lead_assignment")
    ids = [i for i in cfg.get("user_ids", []) if (u := db.get(User, i)) is not None and u.is_active]
    if not ids:
        return None
    idx = (int(cfg.get("last_index", -1)) + 1) % len(ids)
    set_setting(db, "lead_assignment", {**cfg, "last_index": idx}, None)
    return ids[idx]


def log_activity(db: Session, lead: Lead, type_: str, body: str | None = None, *, user_id: int | None = None, meta: dict | None = None) -> LeadActivity:
    act = LeadActivity(lead_id=lead.id, type=type_, body=body, meta=meta, by_user_id=user_id, at=now())
    db.add(act)
    return act


def whatsapp_url(db: Session, text: str) -> str:
    number = "".join(ch for ch in get_setting(db, "contact").get("whatsapp", "") if ch.isdigit())
    base = f"https://wa.me/{number}" if number else "https://wa.me/"
    return f"{base}?text={urlquote(text)}"


def lead_out(lead: Lead) -> dict:
    data = {c.key: getattr(lead, c.key) for c in Lead.__table__.columns}
    data.update(
        customer=lead.customer,
        package_title=lead.package.title if lead.package else None,
        destination_name=lead.destination.name if lead.destination else (lead.package.destination.name if lead.package else None),
        assignee=lead.assignee,
    )
    return data


def scoped_lead_query(scope: str, user_id: int):
    q = select(Lead)
    if scope == "own":
        q = q.where(Lead.assigned_to == user_id)
    return q


def get_lead_scoped(db: Session, lead_id: int, scope: str, user_id: int) -> Lead:
    lead = db.scalar(scoped_lead_query(scope, user_id).where(Lead.id == lead_id))
    if lead is None:
        raise HTTPException(404, "Lead not found")
    return lead


def change_stage(db: Session, lead: Lead, stage: str, *, user_id: int, lost_reason: str | None, note: str | None) -> None:
    if stage not in LEAD_STAGES:
        raise HTTPException(422, f"Unknown stage {stage}")
    if stage == "lost" and not lost_reason:
        raise HTTPException(422, "Please give a reason when marking a lead as lost")
    old = lead.stage
    lead.stage = stage
    lead.lost_reason = lost_reason if stage == "lost" else None
    lead.updated_by = user_id
    log_activity(db, lead, "stage_change", note, user_id=user_id, meta={"from": old, "to": stage, "lost_reason": lost_reason})


def destination_by_slug(db: Session, slug: str | None) -> Destination | None:
    if not slug:
        return None
    return db.scalar(select(Destination).where(Destination.slug == slug))


def share_url(token: str) -> str:
    return f"{settings.WEB_URL}/itinerary/{token}"


def print_url(token: str) -> str:
    """Website print page; ?print=1 opens the browser's print dialog (Save as PDF)."""
    return f"{settings.WEB_URL}/print/quote/{token}?print=1"


def pdf_link(token: str) -> str:
    """Public 'Download PDF' link for a quote, depending on PDF_MODE."""
    return f"{settings.API_PUBLIC_URL}/public/quotes/{token}/pdf" if settings.server_pdf else print_url(token)
