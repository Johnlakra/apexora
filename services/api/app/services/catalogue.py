from datetime import date, datetime, timezone

from fastapi import HTTPException
from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from app.core.utils import slugify
from app.models import (
    Departure, Destination, Package, PackageDay, PackageExclusion, PackageHotel, PackageInclusion,
    PackageOption, PackagePrice, PackageStop, PolicySet, Region,
)
from app.pricing.engine import OptionRow, PriceRow
from app.schemas.catalogue import PackageIn

CHILD_MODELS = {
    "stops": PackageStop, "itinerary": PackageDay, "hotels": PackageHotel, "inclusions": PackageInclusion,
    "exclusions": PackageExclusion, "options": PackageOption, "prices": PackagePrice, "departures": Departure,
}


def route_string(pkg: Package) -> str:
    return " · ".join(f"{s.city} {s.nights}N" if s.nights else s.city for s in pkg.stops)


def country_count(pkg: Package) -> int:
    return len({s.country for s in pkg.stops if s.country})


def unique_slug(db: Session, model, base: str, exclude_id: int | None = None) -> str:
    base = slugify(base) or "item"
    slug, n = base, 2
    while True:
        q = select(model.id).where(model.slug == slug)
        if exclude_id:
            q = q.where(model.id != exclude_id)
        if db.scalar(q) is None:
            return slug
        slug = f"{base}-{n}"
        n += 1


def offer_active(pkg: Package, at: datetime | None = None) -> bool:
    """R26: an offer is live when it has a label and `at` is inside its (optionally open-ended) window."""
    if not pkg.offer_label:
        return False
    at = aware(at or datetime.now(timezone.utc))
    start, end = aware(pkg.offer_starts_at), aware(pkg.offer_ends_at)
    if start and start > at:
        return False
    return not (end and end < at)


def aware(dt: datetime | None) -> datetime | None:
    """Aware datetimes compare by absolute instant whatever their offset; a naive value (should not happen:
    columns are timestamptz and the schema converts input) is treated as UTC instead of raising TypeError."""
    if dt is None or dt.tzinfo is not None:
        return dt
    return dt.replace(tzinfo=timezone.utc)


def offer_active_clause(at: datetime | None = None):
    """SQL twin of offer_active() for list filters."""
    at = at or datetime.now(timezone.utc)
    return and_(Package.offer_label.is_not(None), Package.offer_label != "",
                or_(Package.offer_starts_at.is_(None), Package.offer_starts_at <= at),
                or_(Package.offer_ends_at.is_(None), Package.offer_ends_at >= at))


def brochure_image(pkg: Package) -> str | None:
    """R29: the uploaded brochure image when the package uses one, else None (web generates it)."""
    return pkg.brochure_url if pkg.brochure_mode == "uploaded" and pkg.brochure_url else None


def public_packages():
    """Base query for anything the website may list: published AND public (R32 private trips never leak)."""
    return select(Package).where(Package.status == "published", Package.visibility == "public")


def lowest_price(pkg: Package) -> PackagePrice | None:
    return min(pkg.prices, key=lambda p: p.selling_price_paise, default=None)


def package_card(pkg: Package) -> dict:
    low = lowest_price(pkg)
    return {
        "id": pkg.id, "uuid": pkg.uuid, "title": pkg.title, "slug": pkg.slug, "subtitle": pkg.subtitle,
        "nights": pkg.nights, "days": pkg.days, "trip_type": pkg.trip_type, "themes": pkg.themes or [],
        "status": pkg.status, "is_featured": pkg.is_featured, "accent": pkg.accent,
        "card_url": pkg.card_url or pkg.hero_url, "hero_url": pkg.hero_url,
        "destination_id": pkg.destination_id,
        "destination_name": pkg.destination.name if pkg.destination else None,
        "destination_slug": pkg.destination.slug if pkg.destination else None,
        "route": route_string(pkg), "countries": country_count(pkg),
        "starting_price_paise": low.selling_price_paise if low else None,
        "market_price_paise": low.market_price_paise if low else None,
        "flights_included": pkg.flights_included, "updated_at": pkg.updated_at,
        "visibility": pkg.visibility, "offer_label": pkg.offer_label, "offer_starts_at": pkg.offer_starts_at,
        "offer_ends_at": pkg.offer_ends_at, "offer_active": offer_active(pkg),
        "brochure_mode": pkg.brochure_mode, "brochure_image": brochure_image(pkg), "brochure_tagline": pkg.brochure_tagline,
        "departure_cities": pkg.departure_cities or [], "brochure_inclusions": pkg.brochure_inclusions or [],
    }


def policies_for(pkg: Package) -> list[dict]:
    if not pkg.policy_set:
        return []
    return [
        {"kind": it.template.kind, "title": it.template.title, "body": it.template.body,
         "rows": it.template.rows, "bullets": it.template.bullets}
        for it in pkg.policy_set.items
    ]


def package_full(pkg: Package) -> dict:
    data = {c.key: getattr(pkg, c.key) for c in Package.__table__.columns}
    data.update({
        "destination_name": pkg.destination.name if pkg.destination else None,
        "destination_slug": pkg.destination.slug if pkg.destination else None,
        "is_international": pkg.destination.is_international if pkg.destination else True,
        "route": route_string(pkg),
        "policies": policies_for(pkg),
        "offer_active": offer_active(pkg),
        "brochure_image": brochure_image(pkg),
    })
    for key in CHILD_MODELS:
        data[key] = list(getattr(pkg, key))
    return data


def get_package(db: Session, package_id: int) -> Package:
    pkg = db.get(Package, package_id)
    if pkg is None:
        raise HTTPException(404, "Package not found")
    return pkg


def get_published_package(db: Session, slug: str) -> Package:
    pkg = db.scalar(public_packages().where(Package.slug == slug))
    if pkg is None:
        raise HTTPException(404, "Package not found")
    return pkg


def _validate(data: PackageIn) -> None:
    orders = [s.order for s in data.stops]
    if len(orders) != len(set(orders)):
        raise HTTPException(422, "Stop order numbers must be unique")
    days = [d.day_number for d in data.itinerary]
    if len(days) != len(set(days)):
        raise HTTPException(422, "Day numbers must be unique")
    keys = [o.key for o in data.options]
    if len(keys) != len(set(keys)):
        raise HTTPException(422, "Option keys must be unique")
    classes = [p.hotel_class for p in data.prices]
    if len(classes) != len(set(classes)):
        raise HTTPException(422, "One price row per hotel class")
    for g in {o.group_key for o in data.options if o.group_key}:
        defaults = [o for o in data.options if o.group_key == g and o.default_selected]
        if len(defaults) > 1:
            raise HTTPException(422, f"Option group '{g}' can have only one default")


def save_package(db: Session, data: PackageIn, *, pkg: Package | None, user_id: int) -> Package:
    _validate(data)
    if db.get(Destination, data.destination_id) is None:
        raise HTTPException(422, "Destination does not exist")
    if data.policy_set_id and db.get(PolicySet, data.policy_set_id) is None:
        raise HTTPException(422, "Policy set does not exist")
    if data.offer_starts_at and data.offer_ends_at and data.offer_ends_at <= data.offer_starts_at:
        raise HTTPException(422, "Offer end must be after the offer start")
    scalar = data.model_dump(exclude=set(CHILD_MODELS))
    if pkg is None:
        pkg = Package(created_by=user_id, status="draft")
        db.add(pkg)
    scalar["slug"] = unique_slug(db, Package, scalar.get("slug") or data.title, exclude_id=pkg.id)
    for k, v in scalar.items():
        setattr(pkg, k, v)
    pkg.updated_by = user_id
    for key, model in CHILD_MODELS.items():
        if key == "departures":
            continue
        rows = getattr(data, key)
        coll = getattr(pkg, key)
        coll.clear()
        db.flush()
        for r in rows:
            coll.append(model(**r.model_dump()))
    _save_departures(db, pkg, data)
    db.flush()
    db.refresh(pkg)
    return pkg


def _save_departures(db: Session, pkg: Package, data: PackageIn) -> None:
    """Upsert by id so departure ids stay stable (quotes and the Fixed departures screen reference them)."""
    existing = {d.id: d for d in pkg.departures}
    keep: set[int] = set()
    for r in data.departures:
        values = r.model_dump(exclude={"id"})
        dep = existing.get(r.id) if r.id else None
        if dep is None:
            pkg.departures.append(Departure(**values))
            continue
        keep.add(dep.id)
        values.pop("seats_booked", None)  # bookings are managed via PATCH /v1/departures, never by the editor
        for k, v in values.items():
            setattr(dep, k, v)
    for dep_id, dep in existing.items():
        if dep_id not in keep:
            pkg.departures.remove(dep)
    db.flush()


def duplicate_package(db: Session, pkg: Package, user_id: int, *, title: str | None = None,
                      overrides: dict | None = None) -> Package:
    base = package_full(pkg) | {"slug": None, "title": title or f"{pkg.title} (copy)"}
    base["departures"] = [{"start_date": d.start_date, "seats_total": d.seats_total, "seats_booked": 0,
                           "price_delta_paise": d.price_delta_paise, "status": "open" if d.status == "sold_out" else d.status}
                          for d in pkg.departures]  # a copy has no bookings
    data = PackageIn.model_validate(base | (overrides or {}))
    return save_package(db, data, pkg=None, user_id=user_id)


def pricing_inputs(pkg: Package) -> tuple[list[PriceRow], list[OptionRow]]:
    today = date.today()
    prices = [
        PriceRow(p.hotel_class, p.market_price_paise, p.selling_price_paise, p.child_with_bed_paise,
                 p.child_without_bed_paise, p.infant_paise, p.single_supplement_paise)
        for p in pkg.prices
        if (p.valid_from is None or p.valid_from <= today) and (p.valid_to is None or p.valid_to >= today)
    ] or [
        PriceRow(p.hotel_class, p.market_price_paise, p.selling_price_paise, p.child_with_bed_paise,
                 p.child_without_bed_paise, p.infant_paise, p.single_supplement_paise)
        for p in pkg.prices
    ]
    options = [
        OptionRow(o.key, o.label, o.price_adult_paise, o.price_child_paise, o.default_selected, o.group_key)
        for o in pkg.options
    ]
    return prices, options


def ensure_region(db: Session, key: str) -> Region:
    r = db.scalar(select(Region).where(Region.key == key))
    if r is None:
        raise HTTPException(422, f"Unknown region {key}")
    return r


def destination_out(d: Destination) -> dict:
    data = {c.key: getattr(d, c.key) for c in Destination.__table__.columns}
    data["region_key"] = d.region.key if d.region else None
    return data


def published_package_counts(db: Session) -> dict[int, int]:
    rows = db.execute(
        select(Package.destination_id, func.count())
        .where(Package.status == "published", Package.visibility == "public").group_by(Package.destination_id)
    ).all()
    return {r[0]: r[1] for r in rows}
