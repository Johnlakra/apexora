"""R27 fixed departures: dated group tours across packages."""
from datetime import date, timedelta

from fastapi import HTTPException
from sqlalchemy import extract, func, select
from sqlalchemy.orm import Session

from app.models import Departure, Destination, Package
from app.schemas.catalogue import DeparturePatch
from app.services.catalogue import lowest_price, package_card

FEW_LEFT_AT = 4  # seats left at or below which an "open" departure is shown as "few left"


def seats_left(dep: Departure) -> int | None:
    if dep.seats_total is None:
        return None
    return max(dep.seats_total - (dep.seats_booked or 0), 0)


def effective_status(dep: Departure) -> str:
    """Stored status, upgraded by seat count so the website never shows 'open' for a full tour."""
    left = seats_left(dep)
    if dep.status in ("closed", "sold_out"):
        return dep.status
    if left == 0:
        return "sold_out"
    if left is not None and left <= FEW_LEFT_AT:
        return "few_left"
    return dep.status


def from_price(pkg: Package, dep: Departure) -> tuple[int | None, int | None]:
    low = lowest_price(pkg)
    if low is None:
        return None, None
    return low.selling_price_paise + (dep.price_delta_paise or 0), low.market_price_paise + (dep.price_delta_paise or 0)


def _month_bounds(month: str) -> tuple[int, int]:
    try:
        year, mon = (int(x) for x in month.split("-"))
        date(year, mon, 1)
    except ValueError as e:
        raise HTTPException(422, "month must look like 2027-05") from e
    return year, mon


def public_departures(db: Session, *, destination: str | None, month: str | None, trip_type: str | None,
                      limit: int) -> list[dict]:
    stmt = (select(Departure, Package).join(Package, Package.id == Departure.package_id)
            .join(Destination, Destination.id == Package.destination_id)
            .where(Package.status == "published", Package.visibility == "public",
                   Departure.start_date >= date.today(), Departure.status != "closed"))
    if destination:
        stmt = stmt.where(Destination.slug == destination)
    if trip_type:
        stmt = stmt.where(Package.trip_type == trip_type)
    if month:
        year, mon = _month_bounds(month)
        stmt = stmt.where(extract("year", Departure.start_date) == year, extract("month", Departure.start_date) == mon)
    rows = db.execute(stmt.order_by(Departure.start_date, Package.sort_order).limit(limit)).unique().all()
    out = []
    for dep, pkg in rows:
        price, market = from_price(pkg, dep)
        out.append({
            "id": dep.id, "start_date": dep.start_date, "end_date": dep.start_date + timedelta(days=max(pkg.days - 1, 0)),
            "seats_total": dep.seats_total, "seats_left": seats_left(dep), "status": effective_status(dep),
            "price_delta_paise": dep.price_delta_paise, "from_price_paise": price, "market_price_paise": market,
            "package": package_card(pkg),
        })
    return out


def departure_row(dep: Departure, pkg: Package) -> dict:
    price, _ = from_price(pkg, dep)
    return {
        "id": dep.id, "package_id": pkg.id, "package_title": pkg.title, "package_slug": pkg.slug,
        "package_status": pkg.status, "trip_type": pkg.trip_type,
        "destination_name": pkg.destination.name if pkg.destination else None,
        "start_date": dep.start_date, "end_date": dep.start_date + timedelta(days=max(pkg.days - 1, 0)),
        "seats_total": dep.seats_total, "seats_booked": dep.seats_booked, "seats_left": seats_left(dep),
        "price_delta_paise": dep.price_delta_paise, "status": dep.status, "from_price_paise": price,
    }


def list_departures(db: Session, *, package_id: int | None, destination_id: int | None, date_from: date | None,
                    date_to: date | None, include_past: bool, page: int, page_size: int) -> dict:
    stmt = select(Departure, Package).join(Package, Package.id == Departure.package_id)
    if package_id:
        stmt = stmt.where(Departure.package_id == package_id)
    if destination_id:
        stmt = stmt.where(Package.destination_id == destination_id)
    if not include_past and date_from is None:
        stmt = stmt.where(Departure.start_date >= date.today())
    if date_from:
        stmt = stmt.where(Departure.start_date >= date_from)
    if date_to:
        stmt = stmt.where(Departure.start_date <= date_to)
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = db.execute(stmt.order_by(Departure.start_date).offset((page - 1) * page_size).limit(page_size)).unique().all()
    return {"items": [departure_row(d, p) for d, p in rows], "total": total, "page": page, "page_size": page_size}


def patch_departure(db: Session, dep: Departure, body: DeparturePatch) -> None:
    data = body.model_dump(exclude_unset=True)
    for key in ("start_date", "status"):
        if key in data and data[key] is None:
            raise HTTPException(422, f"{key} cannot be empty")
    total = data.get("seats_total", dep.seats_total)
    booked = data.get("seats_booked", dep.seats_booked) or 0
    if total is not None and booked > total:
        raise HTTPException(422, "Seats booked cannot be more than total seats")
    if "seats_booked" in data and data["seats_booked"] is None:
        data["seats_booked"] = 0
    for k, v in data.items():
        setattr(dep, k, v)
    db.flush()
