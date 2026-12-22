"""R28 reviews with trip photos: ERP output, public output and public queries."""
from fastapi import HTTPException
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.storage import delivery_url
from app.models import Destination, Package, Testimonial

# Every cache tag the website uses for pages that show reviews (apps/web/lib/api.ts):
# getPage("home") -> ["pages", "page:home", "home"], getPackage -> ["packages", "package:<slug>"].
REVALIDATE_TAGS = ["home", "page:home", "pages", "site", "packages", "testimonials"]


def _public_package(t: Testimonial) -> Package | None:
    pkg = t.package
    return pkg if pkg is not None and pkg.status == "published" and pkg.visibility == "public" else None


def testimonial_out(t: Testimonial) -> dict:
    data = {c.key: getattr(t, c.key) for c in Testimonial.__table__.columns}
    data["photos"] = list(t.photos or [])
    data.update(package_title=t.package.title if t.package else None, package_slug=t.package.slug if t.package else None,
                destination_name=t.destination.name if t.destination else None)
    return data


def testimonial_public(t: Testimonial) -> dict:
    pkg = _public_package(t)  # don't link to drafts or private custom trips
    dest = t.destination or (pkg.destination if pkg else None)
    return {
        "id": t.id, "name": t.name, "city": t.city, "trip": t.trip, "quote": t.quote, "rating": t.rating,
        "image_url": delivery_url(t.image_url), "video_url": t.video_url,
        "photos": [delivery_url(u) for u in (t.photos or [])], "travel_month": t.travel_month,
        "package_slug": pkg.slug if pkg else None, "package_title": pkg.title if pkg else None,
        "destination_slug": dest.slug if dest and dest.is_published else None,
        "destination_name": dest.name if dest else None,
    }


def prepare_testimonial(db: Session, data: dict) -> dict:
    if data.get("package_id") and db.get(Package, data["package_id"]) is None:
        raise HTTPException(422, "Package does not exist")
    if data.get("destination_id") and db.get(Destination, data["destination_id"]) is None:
        raise HTTPException(422, "Destination does not exist")
    if data.get("package_id") and not data.get("destination_id"):
        data["destination_id"] = db.get(Package, data["package_id"]).destination_id
    data["photos"] = [u.strip() for u in data.get("photos") or [] if u and u.strip()]
    return data


def published_query():
    return select(Testimonial).where(Testimonial.is_published.is_(True))


def for_package(db: Session, package_id: int, limit: int = 12) -> list[dict]:
    rows = db.scalars(published_query().where(Testimonial.package_id == package_id)
                      .order_by(Testimonial.sort_order, Testimonial.id.desc()).limit(limit)).unique()
    return [testimonial_public(t) for t in rows]


def public_page(db: Session, *, package: str | None, destination: str | None, with_photos: bool,
                page: int, page_size: int) -> dict:
    stmt = published_query()
    if package:
        stmt = stmt.where(Testimonial.package_id.in_(
            select(Package.id).where(Package.slug == package, Package.visibility == "public")))
    if destination:
        dest_ids = select(Destination.id).where(Destination.slug == destination)
        stmt = stmt.where(or_(Testimonial.destination_id.in_(dest_ids),
                              Testimonial.package_id.in_(select(Package.id).where(Package.destination_id.in_(dest_ids)))))
    if with_photos:
        stmt = stmt.where(func.cardinality(Testimonial.photos) > 0)
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = db.scalars(stmt.order_by(Testimonial.sort_order, Testimonial.id.desc())
                      .offset((page - 1) * page_size).limit(page_size)).unique()
    return {"items": [testimonial_public(t) for t in rows], "total": total, "page": page, "page_size": page_size}


def all_published(db: Session, limit: int = 30) -> list[dict]:
    rows = db.scalars(published_query().order_by(Testimonial.sort_order, Testimonial.id.desc()).limit(limit)).unique()
    return [testimonial_public(t) for t in rows]


def moments(db: Session, limit: int = 24) -> list[dict]:
    """Flattened trip photos for the homepage 'Traveller moments' gallery."""
    out: list[dict] = []
    stmt = published_query().where(func.cardinality(Testimonial.photos) > 0).order_by(Testimonial.sort_order, Testimonial.id.desc())
    for t in db.scalars(stmt).unique():
        pub = testimonial_public(t)
        for url in pub["photos"]:
            out.append({"url": url, "name": t.name, "trip": t.trip, "travel_month": t.travel_month,
                        "package_slug": pub["package_slug"], "testimonial_id": t.id})
            if len(out) >= limit:
                return out
    return out
