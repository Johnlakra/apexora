from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.crud import crud_router
from app.core.audit import audit, snapshot
from app.core.idempotency import Idempotency, idempotency_header
from app.core.permissions import Principal, require
from app.core.security import create_preview_token
from app.db.session import get_db
from app.models import Activity, Destination, Hotel, Package, PolicySet, PolicySetItem, PolicyTemplate
from app.schemas.catalogue import (
    ActivityIn, ActivityOut, DestinationIn, DestinationOut, HotelLibIn, HotelLibOut, PackageCard, PackageChoice, PackageIn,
    PackageOut, PolicySetIn, PolicySetOut, PolicyTemplateIn, PolicyTemplateOut, PreviewTokenOut,
)
from app.schemas.common import Page
from app.services.catalogue import (
    destination_out, duplicate_package, ensure_region, get_package, offer_active_clause, package_card, package_full,
    save_package, unique_slug,
)
from app.services.notify import revalidate

router = APIRouter()


# ---------- destinations ----------
def _prep_destination(db: Session, data: dict) -> dict:
    region = ensure_region(db, data.pop("region_key"))
    data["region_id"] = region.id
    data["is_international"] = region.key == "international"
    data["slug"] = unique_slug(db, Destination, data.get("slug") or data["name"], exclude_id=data.get("_id"))
    return data


router.include_router(crud_router(
    prefix="/destinations", tag="Destinations", model=Destination, in_schema=DestinationIn, out_schema=DestinationOut,
    module="destinations", order_by="sort_order", to_out=destination_out, prepare=_prep_destination,
    revalidate_tags=["destinations", "home"],
))
router.include_router(crud_router(
    prefix="/hotels", tag="Hotels", model=Hotel, in_schema=HotelLibIn, out_schema=HotelLibOut, module="hotels",
    search=("name", "city"), order_by="name",
))
router.include_router(crud_router(
    prefix="/activities", tag="Activities", model=Activity, in_schema=ActivityIn, out_schema=ActivityOut,
    module="activities", search=("name", "city"), order_by="name", filters=("category",),
))
router.include_router(crud_router(
    prefix="/policy-templates", tag="Policy templates", model=PolicyTemplate, in_schema=PolicyTemplateIn,
    out_schema=PolicyTemplateOut, module="policies", search=("name", "title"), order_by="kind", filters=("kind",),
    revalidate_tags=["packages"],
))


# ---------- policy sets ----------
def _set_out(s: PolicySet) -> dict:
    return {"id": s.id, "name": s.name, "description": s.description, "template_ids": [i.policy_template_id for i in s.items]}


@router.get("/policy-sets", response_model=list[PolicySetOut], tags=["Policy sets"])
def list_sets(db: Session = Depends(get_db), _: Principal = Depends(require("policies", "list"))):
    return [_set_out(s) for s in db.scalars(select(PolicySet).order_by(PolicySet.name))]


@router.post("/policy-sets", response_model=PolicySetOut, status_code=201, tags=["Policy sets"])
@router.put("/policy-sets/{set_id}", response_model=PolicySetOut, tags=["Policy sets"])
def save_set(body: PolicySetIn, set_id: int | None = None, db: Session = Depends(get_db),
             p: Principal = Depends(require("policies", "update"))):
    s = db.get(PolicySet, set_id) if set_id else PolicySet(created_by=p.id)
    if s is None:
        raise HTTPException(404, "Policy set not found")
    s.name, s.description = body.name, body.description
    s.items.clear()
    for i, tid in enumerate(body.template_ids):
        if db.get(PolicyTemplate, tid) is None:
            raise HTTPException(422, f"Unknown policy template {tid}")
        s.items.append(PolicySetItem(policy_template_id=tid, sort_order=i))
    db.add(s)
    db.flush()
    audit(db, actor_id=p.id, module="policies", entity="policy_set", entity_id=s.id, action="save", after=body.model_dump(), ip=p.ip)
    db.commit()
    db.refresh(s)
    return _set_out(s)


# ---------- packages ----------
@router.get("/packages", response_model=Page[PackageCard], tags=["Packages"])
def list_packages(db: Session = Depends(get_db), _: Principal = Depends(require("packages", "list")),
                  q: str | None = None, status: str | None = None, destination_id: int | None = None,
                  visibility: str | None = Query(None, pattern="^(public|private)$"), offer: bool | None = None,
                  page: int = Query(1, ge=1), page_size: int = Query(50, le=200)):
    stmt = select(Package)
    if visibility:
        stmt = stmt.where(Package.visibility == visibility)
    if offer:
        stmt = stmt.where(offer_active_clause())
    if q:
        stmt = stmt.where(or_(Package.title.ilike(f"%{q}%"), Package.subtitle.ilike(f"%{q}%")))
    if status:
        stmt = stmt.where(Package.status == status)
    if destination_id:
        stmt = stmt.where(Package.destination_id == destination_id)
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = db.scalars(stmt.order_by(Package.updated_at.desc()).offset((page - 1) * page_size).limit(page_size)).unique().all()
    return {"items": [package_card(r) for r in rows], "total": total, "page": page, "page_size": page_size}


OPTIONS_LIMIT = 2000


@router.get("/packages/options", response_model=list[PackageChoice], tags=["Packages"])
def package_options(db: Session = Depends(get_db), _: Principal = Depends(require("packages", "list")),
                    status: str | None = Query(None, pattern="^(draft|published|archived)$"),
                    visibility: str | None = Query(None, pattern="^(public|private)$"),
                    destination_id: int | None = None):
    """Every package (up to 2000) as small rows, for dropdowns and the launch checklist. Columns only, no children."""
    stmt = select(Package.id, Package.title, Package.slug, Package.nights, Package.status, Package.visibility,
                  Package.destination_id)
    if status:
        stmt = stmt.where(Package.status == status)
    if visibility:
        stmt = stmt.where(Package.visibility == visibility)
    if destination_id:
        stmt = stmt.where(Package.destination_id == destination_id)
    rows = db.execute(stmt.order_by(Package.title).limit(OPTIONS_LIMIT)).all()
    return [r._asdict() for r in rows]


@router.get("/packages/{package_id}", response_model=PackageOut, tags=["Packages"])
def read_package(package_id: int, db: Session = Depends(get_db), _: Principal = Depends(require("packages", "view"))):
    return package_full(get_package(db, package_id))


@router.get("/packages/{package_id}/preview-token", response_model=PreviewTokenOut, tags=["Packages"])
def preview_token(package_id: int, db: Session = Depends(get_db), _: Principal = Depends(require("packages", "view"))):
    """30-min token for GET /public/packages/preview/{token} (drafts + private trips; web /brochure preview)."""
    pkg = get_package(db, package_id)
    token, expires_at = create_preview_token(pkg.id)
    return PreviewTokenOut(token=token, expires_at=expires_at, slug=pkg.slug)


@router.post("/packages", response_model=PackageOut, status_code=201, tags=["Packages"])
def create_package(body: PackageIn, db: Session = Depends(get_db), p: Principal = Depends(require("packages", "create")),
                   idempotency_key: str | None = Depends(idempotency_header)):
    idem = Idempotency(db, scope="packages", key=idempotency_key, user_id=p.id)
    if (prior := idem.begin()) is not None:
        return package_full(get_package(db, prior.entity_id))
    pkg = save_package(db, body, pkg=None, user_id=p.id)
    audit(db, actor_id=p.id, module="packages", entity="package", entity_id=pkg.id, action="create", after=snapshot(pkg), ip=p.ip)
    idem.finish(entity_id=pkg.id)
    db.commit()
    return package_full(pkg)


@router.put("/packages/{package_id}", response_model=PackageOut, tags=["Packages"])
def update_package(package_id: int, body: PackageIn, bg: BackgroundTasks, db: Session = Depends(get_db),
                   p: Principal = Depends(require("packages", "update"))):
    pkg = get_package(db, package_id)
    before = snapshot(pkg)
    old_slug = pkg.slug
    pkg = save_package(db, body, pkg=pkg, user_id=p.id)
    audit(db, actor_id=p.id, module="packages", entity="package", entity_id=pkg.id, action="update", before=before, after=snapshot(pkg), ip=p.ip)
    db.commit()
    if pkg.status == "published" or before.get("status") == "published":
        bg.add_task(revalidate, ["packages", f"package:{pkg.slug}", f"package:{old_slug}", "home", "page:home", "pages",
                                 "destinations", "departures", "offers"])
    return package_full(pkg)


@router.post("/packages/{package_id}/status", response_model=PackageOut, tags=["Packages"])
def set_status(package_id: int, status: str, bg: BackgroundTasks, db: Session = Depends(get_db),
               p: Principal = Depends(require("packages", "publish"))):
    if status not in ("draft", "published", "archived"):
        raise HTTPException(422, "Status must be draft, published or archived")
    pkg = get_package(db, package_id)
    if status == "published":
        missing = [n for n, ok in (("stops", pkg.stops), ("day-by-day", pkg.itinerary), ("prices", pkg.prices)) if not ok]
        if missing:
            raise HTTPException(422, f"Add {', '.join(missing)} before publishing")
    before = pkg.status
    pkg.status = status
    pkg.updated_by = p.id
    audit(db, actor_id=p.id, module="packages", entity="package", entity_id=pkg.id, action=f"status:{status}",
          before={"status": before}, after={"status": status}, ip=p.ip)
    db.commit()
    bg.add_task(revalidate, ["packages", f"package:{pkg.slug}", "home", "page:home", "pages", "destinations", "departures", "offers"])
    return package_full(pkg)


@router.post("/packages/{package_id}/duplicate", response_model=PackageOut, status_code=201, tags=["Packages"])
def duplicate(package_id: int, db: Session = Depends(get_db), p: Principal = Depends(require("packages", "create")),
              idempotency_key: str | None = Depends(idempotency_header)):
    idem = Idempotency(db, scope=f"package_duplicate:{package_id}", key=idempotency_key, user_id=p.id)
    if (prior := idem.begin()) is not None:
        return package_full(get_package(db, prior.entity_id))
    copy = duplicate_package(db, get_package(db, package_id), p.id)
    audit(db, actor_id=p.id, module="packages", entity="package", entity_id=copy.id, action="duplicate",
          after={"from": package_id}, ip=p.ip)
    idem.finish(entity_id=copy.id)
    db.commit()
    return package_full(copy)


@router.delete("/packages/{package_id}", status_code=204, tags=["Packages"])
def delete_package(package_id: int, bg: BackgroundTasks, db: Session = Depends(get_db),
                   p: Principal = Depends(require("packages", "delete"))):
    pkg = get_package(db, package_id)
    if pkg.status == "published":
        raise HTTPException(400, "Unpublish (archive) the package before deleting it")
    from app.models import Lead
    if db.scalar(select(Lead.id).where(Lead.package_id == pkg.id).limit(1)):
        raise HTTPException(409, "Leads reference this package — archive it instead")
    audit(db, actor_id=p.id, module="packages", entity="package", entity_id=pkg.id, action="delete", before=snapshot(pkg), ip=p.ip)
    db.delete(pkg)
    db.commit()
