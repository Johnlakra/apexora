import uuid
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.crud import crud_router
from app.core.audit import audit, snapshot
from app.core.config import settings
from app.core.permissions import Principal, require
from app.db.session import get_db
from app.models import AuditLog, Banner, Customer, Faq, Lead, Media, Package, Page, PageSection, Quote, Testimonial
from app.models.content import SECTION_TYPES
from app.schemas.common import Page as PageOf
from app.schemas.content import (
    BannerIn, BannerOut, FaqIn, FaqOut, PageIn, PageOut, SectionsReplace, SettingIn, TestimonialIn, TestimonialOut,
)
from app.services.notify import revalidate
from app.services.settings_store import DEFAULTS, get_setting, set_setting

router = APIRouter()

router.include_router(crud_router(prefix="/banners", tag="Banners", model=Banner, in_schema=BannerIn, out_schema=BannerOut,
                                  module="site_content", search=("title",), revalidate_tags=["site"]))
router.include_router(crud_router(prefix="/testimonials", tag="Testimonials", model=Testimonial, in_schema=TestimonialIn,
                                  out_schema=TestimonialOut, module="site_content", order_by="sort_order", revalidate_tags=["home", "site"]))
router.include_router(crud_router(prefix="/faqs", tag="FAQs", model=Faq, in_schema=FaqIn, out_schema=FaqOut, module="site_content",
                                  search=("question",), order_by="sort_order", filters=("scope",), revalidate_tags=["site", "packages"]))


# ---------- settings ----------
@router.get("/site/settings", tags=["Website"])
def read_settings(db: Session = Depends(get_db), _: Principal = Depends(require("settings", "view"))):
    return {k: get_setting(db, k) for k in DEFAULTS}


@router.put("/site/settings/{key}", tags=["Website"])
def write_setting(key: str, body: SettingIn, bg: BackgroundTasks, db: Session = Depends(get_db),
                  p: Principal = Depends(require("settings", "update"))):
    if key not in DEFAULTS:
        raise HTTPException(404, "Unknown setting")
    before = get_setting(db, key)
    value = set_setting(db, key, body.value, p.id)
    audit(db, actor_id=p.id, module="settings", entity="site_setting", entity_id=key, action="update", before=before, after=value, ip=p.ip)
    db.commit()
    bg.add_task(revalidate, ["site"])
    return value


# ---------- pages & sections ----------
@router.get("/site/section-types", tags=["Website"])
def section_types(_: Principal = Depends(require("site_content", "list"))):
    return SECTION_TYPES


@router.get("/site/pages", response_model=list[PageOut], tags=["Website"])
def list_pages(db: Session = Depends(get_db), _: Principal = Depends(require("site_content", "list"))):
    return db.scalars(select(Page).order_by(Page.slug)).all()


@router.get("/site/pages/{page_id}", response_model=PageOut, tags=["Website"])
def get_page(page_id: int, db: Session = Depends(get_db), _: Principal = Depends(require("site_content", "view"))):
    page = db.get(Page, page_id)
    if page is None:
        raise HTTPException(404, "Page not found")
    return page


@router.post("/site/pages", response_model=PageOut, status_code=201, tags=["Website"])
def create_page(body: PageIn, db: Session = Depends(get_db), p: Principal = Depends(require("site_content", "create"))):
    if db.scalar(select(Page.id).where(Page.slug == body.slug)):
        raise HTTPException(409, "Slug already used")
    page = Page(**body.model_dump(), created_by=p.id)
    db.add(page)
    db.flush()
    audit(db, actor_id=p.id, module="site_content", entity="page", entity_id=page.id, action="create", after=body.model_dump(), ip=p.ip)
    db.commit()
    return page


@router.put("/site/pages/{page_id}/sections", response_model=PageOut, tags=["Website"])
def replace_sections(page_id: int, body: SectionsReplace, bg: BackgroundTasks, db: Session = Depends(get_db),
                     p: Principal = Depends(require("site_content", "update"))):
    """Save the whole ordered section list (drag-reorder, toggle, edit) in one call."""
    page = db.get(Page, page_id)
    if page is None:
        raise HTTPException(404, "Page not found")
    unknown = {s.type for s in body.sections} - set(SECTION_TYPES)
    if unknown:
        raise HTTPException(422, f"Unknown section types: {', '.join(sorted(unknown))}")
    before = [snapshot(s) for s in page.sections]
    page.sections.clear()
    db.flush()
    for i, s in enumerate(body.sections):
        page.sections.append(PageSection(type=s.type, label=s.label, props=s.props, sort_order=i, is_visible=s.is_visible,
                                         created_by=p.id, updated_by=p.id))
    page.updated_by = p.id
    db.flush()
    audit(db, actor_id=p.id, module="site_content", entity="page", entity_id=page.id, action="sections",
          before={"sections": before}, after=body.model_dump(), ip=p.ip)
    db.commit()
    db.refresh(page)
    if page.is_published:
        bg.add_task(revalidate, [f"page:{page.slug}", "home" if page.slug == "home" else f"page:{page.slug}"])
    return page


@router.post("/site/publish", tags=["Website"])
def publish_all(bg: BackgroundTasks, p: Principal = Depends(require("site_content", "publish"))):
    bg.add_task(revalidate, ["site", "home", "packages", "destinations", "pages"])
    return {"detail": "Website refresh requested. Changes appear within a minute."}


# ---------- media ----------
ALLOWED = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/avif": ".avif", "image/svg+xml": ".svg",
           "application/pdf": ".pdf", "video/mp4": ".mp4"}


@router.post("/media", tags=["Media"], status_code=201)
async def upload(file: UploadFile = File(...), alt: str | None = None, db: Session = Depends(get_db),
                 p: Principal = Depends(require("media", "create"))):
    ext = ALLOWED.get(file.content_type or "")
    if not ext:
        raise HTTPException(415, "Upload JPG, PNG, WebP, AVIF, SVG, PDF or MP4")
    data = await file.read()
    if len(data) > 20 * 1024 * 1024:
        raise HTTPException(413, "File is larger than 20 MB")
    key = f"uploads/{uuid.uuid4().hex}{ext}"
    path = Path(settings.MEDIA_ROOT) / key
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    width = height = None
    if file.content_type.startswith("image/") and ext != ".svg":
        try:
            from PIL import Image
            with Image.open(path) as im:
                width, height = im.size
        except Exception:  # noqa: BLE001
            pass
    m = Media(url=f"{settings.API_PUBLIC_URL}{settings.MEDIA_URL}/{key}", storage_key=key, mime=file.content_type,
              width=width, height=height, size_bytes=len(data), alt=alt,
              kind="image" if file.content_type.startswith("image/") else ("pdf" if ext == ".pdf" else "video"), created_by=p.id)
    db.add(m)
    db.flush()
    audit(db, actor_id=p.id, module="media", entity="media", entity_id=m.id, action="upload", after={"url": m.url}, ip=p.ip)
    db.commit()
    return {"id": m.id, "url": m.url, "width": width, "height": height, "mime": m.mime, "alt": m.alt}


@router.get("/media", tags=["Media"])
def list_media(db: Session = Depends(get_db), _: Principal = Depends(require("media", "list")),
               page: int = Query(1, ge=1), page_size: int = Query(48, le=200)):
    total = db.scalar(select(func.count(Media.id)))
    rows = db.scalars(select(Media).order_by(Media.created_at.desc()).offset((page - 1) * page_size).limit(page_size)).all()
    return {"items": [{"id": m.id, "url": m.url, "width": m.width, "height": m.height, "mime": m.mime, "alt": m.alt,
                       "created_at": m.created_at} for m in rows], "total": total, "page": page, "page_size": page_size}


# ---------- audit ----------
@router.get("/audit-logs", tags=["Audit"])
def audit_logs(db: Session = Depends(get_db), _: Principal = Depends(require("audit_log", "list")),
               module: str | None = None, actor_user_id: int | None = None,
               page: int = Query(1, ge=1), page_size: int = Query(50, le=200)):
    stmt = select(AuditLog)
    if module:
        stmt = stmt.where(AuditLog.module == module)
    if actor_user_id:
        stmt = stmt.where(AuditLog.actor_user_id == actor_user_id)
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = db.scalars(stmt.order_by(AuditLog.at.desc()).offset((page - 1) * page_size).limit(page_size)).all()
    return {"items": [{c.key: getattr(r, c.key) for c in AuditLog.__table__.columns} for r in rows],
            "total": total, "page": page, "page_size": page_size}


# ---------- dashboard ----------
@router.get("/dashboard/summary", tags=["Dashboard"])
def dashboard(db: Session = Depends(get_db), p: Principal = Depends(require("dashboard", "view"))):
    from datetime import datetime, timedelta, timezone
    scope_all = p.perms.scope("leads") == "all"
    base = select(Lead) if scope_all else select(Lead).where(Lead.assigned_to == p.id)
    sub = base.subquery()
    t = datetime.now(timezone.utc)
    today = t.replace(hour=0, minute=0, second=0, microsecond=0)

    def count(*conds):
        stmt = select(func.count()).select_from(sub)
        for c in conds:
            stmt = stmt.where(c)
        return db.scalar(stmt)

    by_stage = dict(db.execute(select(sub.c.stage, func.count()).group_by(sub.c.stage)).all())
    by_source = dict(db.execute(select(sub.c.source, func.count()).group_by(sub.c.source)).all())
    week = [{"date": (today - timedelta(days=i)).date().isoformat(),
             "count": count(sub.c.created_at >= today - timedelta(days=i), sub.c.created_at < today - timedelta(days=i - 1))}
            for i in range(13, -1, -1)]
    top = db.execute(
        select(Package.title, func.count(sub.c.id)).join(sub, sub.c.package_id == Package.id)
        .group_by(Package.title).order_by(func.count(sub.c.id).desc()).limit(5)
    ).all()
    total = count()
    won = by_stage.get("won", 0)
    return {
        "new_today": count(sub.c.created_at >= today),
        "new_week": count(sub.c.created_at >= today - timedelta(days=7)),
        "open": count(sub.c.stage.notin_(["won", "lost"])),
        "follow_ups_today": count(sub.c.next_follow_up_at >= today, sub.c.next_follow_up_at < today + timedelta(days=1)),
        "overdue": count(sub.c.next_follow_up_at < t, sub.c.stage.notin_(["won", "lost"])),
        "unassigned": count(sub.c.assigned_to.is_(None)) if scope_all else 0,
        "conversion_rate": round(won / total * 100, 1) if total else 0,
        "by_stage": by_stage, "by_source": by_source, "daily": week,
        "top_packages": [{"title": r[0], "leads": r[1]} for r in top],
        "quotes_sent_week": db.scalar(select(func.count(Quote.id)).where(Quote.status == "sent", Quote.updated_at >= today - timedelta(days=7))) if scope_all else None,
        "customers": db.scalar(select(func.count(Customer.id))) if scope_all else None,
        "published_packages": db.scalar(select(func.count(Package.id)).where(Package.status == "published")),
    }
