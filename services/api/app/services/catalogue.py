from datetime import date

from fastapi import HTTPException
from sqlalchemy import func, select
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
    pkg = db.scalar(select(Package).where(Package.slug == slug, Package.status == "published"))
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
    scalar = data.model_dump(exclude=set(CHILD_MODELS))
    if pkg is None:
        pkg = Package(created_by=user_id, status="draft")
        db.add(pkg)
    scalar["slug"] = unique_slug(db, Package, scalar.get("slug") or data.title, exclude_id=pkg.id)
    for k, v in scalar.items():
        setattr(pkg, k, v)
    pkg.updated_by = user_id
    for key, model in CHILD_MODELS.items():
        rows = getattr(data, key)
        coll = getattr(pkg, key)
        coll.clear()
        db.flush()
        for r in rows:
            coll.append(model(**r.model_dump(exclude={"id"} if key == "departures" else set())))
    db.flush()
    db.refresh(pkg)
    return pkg


def duplicate_package(db: Session, pkg: Package, user_id: int) -> Package:
    data = PackageIn.model_validate(package_full(pkg) | {"slug": None, "title": f"{pkg.title} (copy)"})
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
        select(Package.destination_id, func.count()).where(Package.status == "published").group_by(Package.destination_id)
    ).all()
    return {r[0]: r[1] for r in rows}
