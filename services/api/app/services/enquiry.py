"""Public enquiry -> customer + lead (+ quote). R25: never create duplicates on double-submit or retry.

1. Idempotency key (header `Idempotency-Key`, or body `client_ref`): the same key returns the first response,
   including its quote token. Keys are namespaced to the public website (user 0, scope "enquiry").
2. Repeat folding: same normalised phone + same package (or, without a package, the same destination) within
   10 minutes goes onto the first lead as a "Repeat enquiry" activity instead of creating a new lead. Without
   the original key the visitor only gets the lead code back (never someone's quote token), unless they changed
   the selection: then a new quote version is created on that lead and its token returned (this request made it).
   A per-phone Postgres advisory lock makes two simultaneous submits fold instead of both creating a lead.
"""
from datetime import datetime, timedelta, timezone

from fastapi import BackgroundTasks, HTTPException
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.idempotency import Idempotency, clean_key
from app.core.utils import lead_code, normalize_phone
from app.models import Customer, Destination, Lead, Package, Quote
from app.schemas.crm import EnquiryIn
from app.services.crm import (
    create_quote, destination_by_slug, find_or_create_customer, log_activity, next_assignee, pdf_link,
    resolve_package, share_url, whatsapp_url,
)
from app.services.notify import send_email
from app.services.settings_store import get_setting

SCOPE = "enquiry"
REPEAT_WINDOW = timedelta(minutes=10)
PUBLIC_SOURCES = ("website_form", "package_pdf", "callback")
RESERVED_KEY_PREFIXES = ("lead:", "internal:", "system:")


def public_key(raw: str | None) -> str | None:
    """Client-supplied key, or None. Reserved prefixes are ignored so no client can address internal records."""
    key = clean_key(raw)
    if key and key.lower().startswith(RESERVED_KEY_PREFIXES):
        return None
    return key


def honeypot_response(db: Session) -> dict:
    return {"lead_code": "APX-0000-0000", "quote_token": None, "whatsapp_url": whatsapp_url(db, "Hi Apexora!"), "pdf_url": None}


def reduced_response(db: Session, lead: Lead) -> dict:
    return {"lead_code": lead.code, "quote_token": None, "pdf_url": None,
            "whatsapp_url": whatsapp_url(db, f"Hi Apexora! My enquiry reference is {lead.code}.")}


def lock_phone(db: Session, phone: str) -> None:
    """Serialise enquiries from one phone number until this transaction ends (Postgres only)."""
    if db.get_bind().dialect.name == "postgresql":
        db.execute(select(func.pg_advisory_xact_lock(func.hashtext(phone))))


def find_recent_repeat(db: Session, phone: str, package_id: int | None, destination_id: int | None,
                       at: datetime | None = None) -> Lead | None:
    since = (at or datetime.now(timezone.utc)) - REPEAT_WINDOW
    stmt = (select(Lead).join(Customer, Customer.id == Lead.customer_id)
            .where(Customer.phone == phone, Lead.created_at >= since, Lead.source.in_(PUBLIC_SOURCES)))
    if package_id:
        stmt = stmt.where(Lead.package_id == package_id)
    else:
        stmt = stmt.where(Lead.package_id.is_(None), Lead.destination_id.is_not_distinct_from(destination_id))
    return db.scalar(stmt.order_by(Lead.created_at).limit(1))


def _latest_selection(db: Session, lead: Lead) -> dict | None:
    return db.scalar(select(Quote.selection).where(Quote.lead_id == lead.id).order_by(Quote.version.desc()).limit(1))


def _fold_repeat(db: Session, idem: Idempotency, lead: Lead, body: EnquiryIn, pkg: Package | None) -> dict:
    sel_json = body.selection.model_dump(mode="json") if body.selection else None
    log_activity(db, lead, "note", "Repeat enquiry — the visitor submitted the form again; no new lead was created.",
                 meta={"repeat": True, "message": body.message, "travel_month": body.travel_month,
                       "selection": sel_json, "destination_slug": body.destination_slug})
    response = reduced_response(db, lead)
    if pkg is not None and body.selection is not None and sel_json != _latest_selection(db, lead):
        quote, token = create_quote(db, lead, pkg, body.selection, user_id=None)
        log_activity(db, lead, "quote_created", f"Quote {quote.number} created from a repeat enquiry with changed choices",
                     meta={"quote_id": quote.id, "total_paise": quote.total_paise})
        response |= {"quote_token": token, "pdf_url": pdf_link(token)}
    idem.finish(entity_id=lead.id, response=response)
    db.commit()
    return response


def _new_lead(db: Session, body: EnquiryIn, cust: Customer, pkg: Package | None, dest: Destination | None,
              key: str | None, ip: str | None) -> Lead:
    sel = body.selection
    lead = Lead(
        code=lead_code(db), customer_id=cust.id, package_id=pkg.id if pkg else None, destination_id=dest.id if dest else None,
        source=body.source, utm_source=body.utm_source, utm_medium=body.utm_medium, utm_campaign=body.utm_campaign,
        referrer_url=body.referrer_url, landing_url=body.landing_url, travel_month=body.travel_month,
        travel_date=sel.travel_date if sel else None, adults=sel.adults if sel else 2,
        children=len(sel.child_ages) if sel else 0, child_ages=sel.child_ages if sel else [],
        budget_band=body.budget_band, message=body.message, stage="new", assigned_to=next_assignee(db),
        consent_at=datetime.now(timezone.utc), ip=ip, idempotency_key=key,
    )
    db.add(lead)
    db.flush()
    log_activity(db, lead, "created", f"Enquiry from website ({body.source})", meta={"package": pkg.slug if pkg else None})
    return lead


def _notify(db: Session, bg: BackgroundTasks, body: EnquiryIn, lead: Lead, cust: Customer, title: str, link: str | None) -> None:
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


def _replay(db: Session, prior) -> dict | None:
    if prior.response:
        return prior.response
    lead = db.get(Lead, prior.entity_id) if prior.entity_id else None
    return reduced_response(db, lead) if lead is not None else None  # None: lead deleted -> treat as new


def submit_enquiry(db: Session, body: EnquiryIn, bg: BackgroundTasks, *, header_key: str | None, ip: str | None) -> dict:
    key = public_key(header_key) or public_key(body.client_ref)
    idem = Idempotency(db, scope=SCOPE, key=key, user_id=None)
    if (prior := idem.begin()) is not None:
        replay = _replay(db, prior)
        if replay is not None:
            return replay
        key, idem = None, Idempotency(db, scope=SCOPE, key=None, user_id=None)
    phone = normalize_phone(body.phone)
    if not phone:
        raise HTTPException(422, "Please enter a valid mobile number")
    pkg = resolve_package(db, body.selection, published_only=True) if body.selection else None
    dest = pkg.destination if pkg else destination_by_slug(db, body.destination_slug)
    lock_phone(db, phone)
    repeat = find_recent_repeat(db, phone, pkg.id if pkg else None, dest.id if dest else None)
    if repeat is not None:
        return _fold_repeat(db, idem, repeat, body, pkg)

    cust = find_or_create_customer(db, name=body.name, phone=body.phone, email=body.email, city=body.city)
    lead = _new_lead(db, body, cust, pkg, dest, key, ip)
    token = None
    if pkg and body.selection:
        _, token = create_quote(db, lead, pkg, body.selection, user_id=None)
    title = pkg.title if pkg else (dest.name if dest else "a holiday")
    response = {"lead_code": lead.code, "quote_token": token,
                "whatsapp_url": whatsapp_url(db, f"Hi Apexora! I just enquired about {title}. My reference is {lead.code}."),
                "pdf_url": pdf_link(token) if token else None}
    idem.finish(entity_id=lead.id, response=response)  # no-op without a key: nothing stored
    try:
        db.commit()
    except IntegrityError:  # same key raced past begin() via lead.idempotency_key
        db.rollback()
        existing = db.scalar(select(Lead).where(Lead.idempotency_key == key)) if key else None
        if existing is None:
            raise
        return reduced_response(db, existing)
    _notify(db, bg, body, lead, cust, title, share_url(token) if token else None)
    return response
