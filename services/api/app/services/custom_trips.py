"""R32: a private copy of a package (or a blank one) built for a single lead."""
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Destination, Lead, Package
from app.schemas.catalogue import PackageIn
from app.services.catalogue import duplicate_package, get_package, save_package

PRIVATE = {"visibility": "private", "trip_type": "fit", "is_featured": False, "offer_label": None,
           "offer_starts_at": None, "offer_ends_at": None, "brochure_mode": "generated", "brochure_url": None}


def _title(lead: Lead, base: str) -> str:
    return f"{lead.customer.name} — {base}"[:200]


def _fallback_destination(db: Session, lead: Lead) -> int:
    if lead.destination_id:
        return lead.destination_id
    if lead.package is not None:
        return lead.package.destination_id
    dest_id = db.scalar(select(Destination.id).order_by(Destination.sort_order, Destination.id).limit(1))
    if dest_id is None:
        raise HTTPException(422, "Add a destination first")
    return dest_id


def create_custom_package(db: Session, lead: Lead, from_package_id: int | None, user_id: int) -> Package:
    if from_package_id:
        source = get_package(db, from_package_id)
        pkg = duplicate_package(db, source, user_id, title=_title(lead, source.title), overrides=PRIVATE | {"departures": []})
    else:
        data = PackageIn(destination_id=_fallback_destination(db, lead), title=_title(lead, "Custom trip"),
                         nights=0, days=1, **PRIVATE)
        pkg = save_package(db, data, pkg=None, user_id=user_id)
    pkg.status = "draft"
    db.flush()
    return pkg
