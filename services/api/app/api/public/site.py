from datetime import datetime, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, Header, HTTPException, Query, Request, Response
from fastapi.responses import RedirectResponse
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.ratelimit import limiter
from app.core.security import decode_preview_token, sha256
from app.db.session import get_db
from app.models import Banner, Destination, Faq, Lead, Package, Page, Quote, Region
from app.pdf.renderer import render_quote_pdf
from app.schemas.crm import EnquiryIn, EnquiryOut, SelectionIn
from app.services import testimonials as reviews
from app.services.catalogue import (
    destination_out, offer_active_clause, package_card, public_packages, published_package_counts,
)
from app.services.crm import log_activity, price_selection, print_url, resolve_package, whatsapp_url
from app.services.enquiry import honeypot_response, submit_enquiry
from app.services.public_package import public_package_detail
from app.services.settings_store import all_public_settings, get_setting

router = APIRouter(prefix="/public", tags=["Public website"])


@router.get("/site")
def site(db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    banners = db.scalars(select(Banner).where(
        Banner.is_active.is_(True), or_(Banner.starts_at.is_(None), Banner.starts_at <= now),
        or_(Banner.ends_at.is_(None), Banner.ends_at >= now))).all()
    regions = db.scalars(select(Region).order_by(Region.sort_order)).all()
    dests = db.scalars(select(Destination).where(Destination.is_published.is_(True)).order_by(Destination.sort_order)).all()
    return {
        "settings": all_public_settings(db),
        "banners": [{"title": b.title, "subtitle": b.subtitle, "image_url": b.image_url, "link": b.link, "placement": b.placement} for b in banners],
        "navigation": [
            {"key": r.key, "name": r.name,
             "destinations": [{"name": d.name, "slug": d.slug} for d in dests if d.region_id == r.id]}
            for r in regions
        ],
    }


def _resolve_section(db: Session, s) -> dict:
    props = dict(s.props or {})
    if s.type == "signature_journeys":
        slugs = props.get("package_slugs") or []
        q = public_packages()
        q = q.where(Package.slug.in_(slugs)) if slugs else q.where(Package.is_featured.is_(True)).order_by(Package.sort_order).limit(props.get("limit", 6))
        pk = {p.slug: p for p in db.scalars(q).unique()}
        ordered = [pk[x] for x in slugs if x in pk] if slugs else list(pk.values())
        props["packages"] = [package_card(p) for p in ordered]
    elif s.type == "destination_rail":
        counts = published_package_counts(db)
        q = select(Destination).where(Destination.is_published.is_(True)).order_by(Destination.sort_order)
        if props.get("region") in ("international", "domestic"):
            q = q.where(Destination.is_international.is_(props["region"] == "international"))
        props["destinations"] = [destination_out(d) | {"package_count": counts.get(d.id, 0)} for d in db.scalars(q)]
    elif s.type == "testimonials":
        props["items"] = reviews.all_published(db, limit=int(props.get("limit") or 30))
    elif s.type == "traveller_moments":
        props["photos"] = reviews.moments(db, limit=int(props.get("limit") or 24))
    elif s.type == "offers":
        q = public_packages().where(offer_active_clause()).order_by(Package.offer_ends_at.asc().nulls_last(), Package.sort_order)
        props["packages"] = [package_card(p) for p in db.scalars(q.limit(int(props.get("limit") or 12))).unique()]
    elif s.type == "faq":
        props["items"] = [{"question": f.question, "answer": f.answer}
                          for f in db.scalars(select(Faq).where(Faq.scope == "global", Faq.is_published.is_(True)).order_by(Faq.sort_order))]
    return {"id": s.id, "type": s.type, "label": s.label, "props": props}


@router.get("/pages/{slug}")
def page(slug: str, db: Session = Depends(get_db)):
    pg = db.scalar(select(Page).where(Page.slug == slug, Page.is_published.is_(True)))
    if pg is None:
        raise HTTPException(404, "Page not found")
    return {"slug": pg.slug, "title": pg.title, "seo_title": pg.seo_title, "seo_description": pg.seo_description,
            "sections": [_resolve_section(db, s) for s in pg.sections if s.is_visible]}


@router.get("/destinations")
def destinations(db: Session = Depends(get_db), region: str | None = None):
    counts = published_package_counts(db)
    q = select(Destination).where(Destination.is_published.is_(True)).order_by(Destination.sort_order)
    if region in ("international", "domestic"):
        q = q.where(Destination.is_international.is_(region == "international"))
    return [destination_out(d) | {"package_count": counts.get(d.id, 0)} for d in db.scalars(q)]


@router.get("/destinations/{slug}")
def destination(slug: str, db: Session = Depends(get_db)):
    d = db.scalar(select(Destination).where(Destination.slug == slug, Destination.is_published.is_(True)))
    if d is None:
        raise HTTPException(404, "Destination not found")
    pkgs = db.scalars(public_packages().where(Package.destination_id == d.id)
                      .order_by(Package.sort_order, Package.nights)).unique().all()
    faqs = db.scalars(select(Faq).where(Faq.scope == "destination", Faq.ref_id == d.id, Faq.is_published.is_(True))).all()
    return destination_out(d) | {"packages": [package_card(p) for p in pkgs],
                                 "faqs": [{"question": f.question, "answer": f.answer} for f in faqs]}


@router.get("/packages")
def packages(db: Session = Depends(get_db), destination: str | None = None, region: str | None = None,
             min_nights: int | None = None, max_nights: int | None = None, theme: str | None = None,
             featured: bool | None = None, offer: bool | None = None, trip_type: str | None = Query(None, pattern="^(group|private|fit)$"),
             q: str | None = None, limit: int = Query(60, le=200)):
    stmt = public_packages().join(Destination)
    if destination:
        stmt = stmt.where(Destination.slug == destination)
    if region in ("international", "domestic"):
        stmt = stmt.where(Destination.is_international.is_(region == "international"))
    if min_nights is not None:
        stmt = stmt.where(Package.nights >= min_nights)
    if max_nights is not None:
        stmt = stmt.where(Package.nights <= max_nights)
    if theme:
        stmt = stmt.where(Package.themes.any(theme))
    if featured:
        stmt = stmt.where(Package.is_featured.is_(True))
    if offer:
        stmt = stmt.where(offer_active_clause())
    if trip_type:
        stmt = stmt.where(Package.trip_type == trip_type)
    if q:
        stmt = stmt.where(or_(Package.title.ilike(f"%{q}%"), Destination.name.ilike(f"%{q}%")))
    rows = db.scalars(stmt.order_by(Package.sort_order, Package.title).limit(limit)).unique().all()
    return [package_card(p) for p in rows]


_PREVIEW_HEADERS = {"Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow"}


@router.get("/packages/preview/{token}")
def package_preview(token: str, response: Response, db: Session = Depends(get_db)):
    """Staff preview (drafts and private trips included) via a 30-min token from GET /v1/packages/{id}/preview-token.
    Same payload as /packages/{slug}. Any invalid, expired or tampered token is a plain 404."""
    response.headers.update(_PREVIEW_HEADERS)
    package_id = decode_preview_token(token)
    pkg = db.get(Package, package_id) if package_id is not None else None
    if pkg is None:
        raise HTTPException(404, "Package not found", headers=_PREVIEW_HEADERS)
    return public_package_detail(db, pkg)


@router.get("/packages/{slug}")
def package(slug: str, db: Session = Depends(get_db)):
    pkg = db.scalar(public_packages().where(Package.slug == slug))
    if pkg is None:
        raise HTTPException(404, "Package not found")
    return public_package_detail(db, pkg)


@router.post("/price-quote")
@limiter.limit("60/minute")
def price_quote(request: Request, sel: SelectionIn, db: Session = Depends(get_db)):
    pkg = resolve_package(db, sel, published_only=True)
    return price_selection(db, pkg, sel)


@router.post("/enquiries", response_model=EnquiryOut, status_code=201)
@limiter.limit(settings.ENQUIRY_RATE_LIMIT)
def enquiry(request: Request, body: EnquiryIn, bg: BackgroundTasks, db: Session = Depends(get_db),
            idempotency_key: str | None = Header(None, alias="Idempotency-Key", max_length=100)):
    """Send the same `Idempotency-Key` header (or `client_ref` in the body) on retries/double-clicks: the first
    response is returned again and nothing new is created. A repeat from the same phone for the same package
    within 10 minutes is also folded into the first lead."""
    if body.website:  # honeypot filled -> pretend success, store nothing
        return honeypot_response(db)
    if not body.consent:
        raise HTTPException(422, "Please allow us to contact you about your trip")
    return submit_enquiry(db, body, bg, header_key=idempotency_key, ip=request.client.host if request.client else None)


def _quote_by_token(db: Session, token: str) -> Quote:
    q = db.scalar(select(Quote).where(Quote.share_token_hash == sha256(token)))
    if q is None:
        raise HTTPException(404, "Itinerary not found")
    return q


@router.get("/quotes/{token}")
def quote_by_token(token: str, request: Request, db: Session = Depends(get_db), track: bool = True):
    q = _quote_by_token(db, token)
    lead = db.get(Lead, q.lead_id)
    # The PDF renderer (headless Chromium) sends track=false so it doesn't count as a customer view.
    if track and "HeadlessChrome" not in (request.headers.get("user-agent") or ""):
        if q.first_opened_at is None:
            q.first_opened_at = datetime.now(timezone.utc)
            log_activity(db, lead, "pdf_opened", f"Customer opened quote {q.number}")
        q.open_count += 1
        db.commit()
    advisor = lead.assignee
    contact = get_setting(db, "contact")
    return {
        "number": q.number, "version": q.version, "status": q.status, "created_at": q.created_at,
        "valid_until": q.valid_until, "customer": {"name": lead.customer.name, "city": lead.customer.city},
        "lead_code": lead.code, "selection": q.selection, "snapshot": q.snapshot, "price_breakdown": q.price_breakdown,
        "pdf_url": q.pdf_url if settings.server_pdf else None,
        "advisor": {"name": advisor.name, "phone": advisor.phone, "email": advisor.email} if advisor else None,
        "company": get_setting(db, "company"), "contact": contact, "social": get_setting(db, "social"),
        "whatsapp_url": whatsapp_url(db, f"Hi Apexora! About my itinerary {q.number}."),
    }


@router.get("/quotes/{token}/pdf")
async def quote_pdf(token: str, db: Session = Depends(get_db), refresh: bool = False):
    q = _quote_by_token(db, token)
    if not settings.server_pdf:  # browser mode: hand over to the website's print page
        return RedirectResponse(print_url(token), status_code=302)
    if not settings.PDF_ENABLED:
        raise HTTPException(503, "PDF generation is not available right now")
    if q.pdf_url is None or refresh:
        slug = q.snapshot.get("package", {}).get("slug", "itinerary")
        q.pdf_url = await render_quote_pdf(token, f"Apexora-{slug}-{q.number}-v{q.version}")
        db.commit()
    return RedirectResponse(q.pdf_url, status_code=302)
