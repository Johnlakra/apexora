from datetime import datetime, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request
from fastapi.responses import RedirectResponse
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.ratelimit import limiter
from app.core.security import sha256
from app.core.utils import lead_code
from app.db.session import get_db
from app.models import Banner, Destination, Faq, Lead, Package, Page, Quote, Region, Testimonial
from app.pdf.renderer import render_quote_pdf
from app.schemas.crm import EnquiryIn, EnquiryOut, SelectionIn
from app.services.catalogue import destination_out, package_card, package_full, published_package_counts
from app.services.crm import (
    create_quote, destination_by_slug, find_or_create_customer, log_activity, next_assignee, price_selection,
    pdf_link, print_url, resolve_package, share_url, whatsapp_url,
)
from app.services.notify import send_email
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
        q = select(Package).where(Package.status == "published")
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
        props["items"] = [{"name": t.name, "city": t.city, "trip": t.trip, "quote": t.quote, "rating": t.rating,
                           "image_url": t.image_url, "video_url": t.video_url}
                          for t in db.scalars(select(Testimonial).where(Testimonial.is_published.is_(True)).order_by(Testimonial.sort_order))]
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
    pkgs = db.scalars(select(Package).where(Package.destination_id == d.id, Package.status == "published")
                      .order_by(Package.sort_order, Package.nights)).unique().all()
    faqs = db.scalars(select(Faq).where(Faq.scope == "destination", Faq.ref_id == d.id, Faq.is_published.is_(True))).all()
    return destination_out(d) | {"packages": [package_card(p) for p in pkgs],
                                 "faqs": [{"question": f.question, "answer": f.answer} for f in faqs]}


@router.get("/packages")
def packages(db: Session = Depends(get_db), destination: str | None = None, region: str | None = None,
             min_nights: int | None = None, max_nights: int | None = None, theme: str | None = None,
             featured: bool | None = None, q: str | None = None, limit: int = Query(60, le=200)):
    stmt = select(Package).join(Destination).where(Package.status == "published")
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
    if q:
        stmt = stmt.where(or_(Package.title.ilike(f"%{q}%"), Destination.name.ilike(f"%{q}%")))
    rows = db.scalars(stmt.order_by(Package.sort_order, Package.title).limit(limit)).unique().all()
    return [package_card(p) for p in rows]


@router.get("/packages/{slug}")
def package(slug: str, db: Session = Depends(get_db)):
    pkg = db.scalar(select(Package).where(Package.slug == slug, Package.status == "published"))
    if pkg is None:
        raise HTTPException(404, "Package not found")
    data = package_full(pkg)
    data["departures"] = [d for d in data["departures"] if d.status != "closed"]
    data["faqs"] = [{"question": f.question, "answer": f.answer} for f in db.scalars(
        select(Faq).where(Faq.scope == "package", Faq.ref_id == pkg.id, Faq.is_published.is_(True)).order_by(Faq.sort_order))]
    from app.schemas.catalogue import PackageOut
    out = PackageOut.model_validate(data).model_dump(mode="json")
    out.pop("policy_set_id", None)
    out["faqs"] = data["faqs"]
    return out


@router.post("/price-quote")
@limiter.limit("60/minute")
def price_quote(request: Request, sel: SelectionIn, db: Session = Depends(get_db)):
    pkg = resolve_package(db, sel, published_only=True)
    return price_selection(db, pkg, sel)


@router.post("/enquiries", response_model=EnquiryOut, status_code=201)
@limiter.limit(settings.ENQUIRY_RATE_LIMIT)
def enquiry(request: Request, body: EnquiryIn, bg: BackgroundTasks, db: Session = Depends(get_db)):
    if body.website:  # honeypot filled -> pretend success, store nothing
        return {"lead_code": "APX-0000-0000", "quote_token": None, "whatsapp_url": whatsapp_url(db, "Hi Apexora!"), "pdf_url": None}
    if not body.consent:
        raise HTTPException(422, "Please allow us to contact you about your trip")
    cust = find_or_create_customer(db, name=body.name, phone=body.phone, email=body.email, city=body.city)
    if not cust.phone:
        raise HTTPException(422, "Please enter a valid mobile number")
    pkg = resolve_package(db, body.selection, published_only=True) if body.selection else None
    dest = pkg.destination if pkg else destination_by_slug(db, body.destination_slug)
    sel = body.selection
    lead = Lead(
        code=lead_code(db), customer_id=cust.id, package_id=pkg.id if pkg else None, destination_id=dest.id if dest else None,
        source=body.source, utm_source=body.utm_source, utm_medium=body.utm_medium, utm_campaign=body.utm_campaign,
        referrer_url=body.referrer_url, landing_url=body.landing_url, travel_month=body.travel_month,
        travel_date=sel.travel_date if sel else None, adults=sel.adults if sel else 2,
        children=len(sel.child_ages) if sel else 0, child_ages=sel.child_ages if sel else [],
        budget_band=body.budget_band, message=body.message, stage="new", assigned_to=next_assignee(db),
        consent_at=datetime.now(timezone.utc), ip=request.client.host if request.client else None,
    )
    db.add(lead)
    db.flush()
    log_activity(db, lead, "created", f"Enquiry from website ({body.source})", meta={"package": pkg.slug if pkg else None})
    token = None
    quote = None
    if pkg and sel:
        quote, token = create_quote(db, lead, pkg, sel, user_id=None)
    db.commit()

    title = pkg.title if pkg else (dest.name if dest else "a holiday")
    wa = whatsapp_url(db, f"Hi Apexora! I just enquired about {title}. My reference is {lead.code}.")
    link = share_url(token) if token else None
    if body.email:
        bg.add_task(send_email, body.email, f"We've received your enquiry — {lead.code}",
                    f"<p>Dear {body.name},</p><p>Thank you for choosing Apexora Holidays. Your reference is <b>{lead.code}</b>. "
                    f"A travel advisor will call you shortly.</p>" + (f"<p><a href='{link}'>View your personalised itinerary</a></p>" if link else ""))
    notify_to = settings.SALES_NOTIFY_EMAIL or get_setting(db, "contact").get("email")
    if notify_to:
        bg.add_task(send_email, notify_to, f"New lead {lead.code}: {body.name} — {title}",
                    f"<p><b>{body.name}</b> · {cust.phone} · {body.email or '-'} · {body.city or '-'}</p>"
                    f"<p>{title} · {body.travel_month or ''} · {body.budget_band or ''}</p><p>{body.message or ''}</p>"
                    f"<p><a href='{settings.ERP_URL}/leads/{lead.id}'>Open in ERP</a></p>")
    return {"lead_code": lead.code, "quote_token": token, "whatsapp_url": wa,
            "pdf_url": pdf_link(token) if token else None}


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
