import csv
import io
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from fastapi.encoders import jsonable_encoder
from fastapi.responses import StreamingResponse
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.audit import audit, snapshot
from app.core.csv_safe import safe_row
from app.core.idempotency import Idempotency, idempotency_header
from app.core.config import settings
from app.core.permissions import Principal, require
from app.db.session import get_db
from app.models import Customer, Lead, LeadActivity, Package, Quote, User
from app.models.crm import LEAD_SOURCES, LEAD_STAGES
from app.pdf.renderer import render_quote_pdf
from app.schemas.common import Page
from app.schemas.crm import (
    ActivityIn, ActivityOut, AssignIn, CustomerIn, CustomerOut, LeadCreate, LeadOut, LeadUpdate, QuoteCreate,
    QuoteCreated, QuoteOut, StageIn,
)
from app.core.utils import lead_code, normalize_phone
from app.services.crm import (
    change_stage, create_quote, find_or_create_customer, get_lead_scoped, lead_out, log_activity, now,
    print_url, resolve_package, scoped_lead_query, share_url, whatsapp_url,
)
from app.services.notify import send_email
from app.services.suppliers import cost_fields


def _quote_out(db: Session, q: Quote, p: Principal) -> dict:
    """QuoteOut dict; cost/margin keys are added only for users who may see supplier costs."""
    out = QuoteOut.model_validate(q).model_dump(exclude={"cost_paise", "margin_paise", "cost_source", "selling_paise"})
    if p.perms.can("suppliers", "view"):
        out |= cost_fields(db, q)
    return out

router = APIRouter()


@router.get("/leads/meta", tags=["Leads"])
def lead_meta(_: Principal = Depends(require("leads", "list"))):
    return {"stages": LEAD_STAGES, "sources": LEAD_SOURCES}


@router.get("/leads", response_model=Page[LeadOut], tags=["Leads"])
def list_leads(
    db: Session = Depends(get_db), p: Principal = Depends(require("leads", "list")),
    q: str | None = None, stage: list[str] | None = Query(None), source: str | None = None,
    customer_type: str | None = Query(None, pattern="^(b2c|b2b)$"),
    assigned_to: int | None = None, unassigned: bool = False, destination_id: int | None = None,
    follow_up: str | None = Query(None, pattern="^(today|overdue|upcoming)$"),
    created_from: datetime | None = None, created_to: datetime | None = None,
    sort: str = Query("-created_at"), page: int = Query(1, ge=1), page_size: int = Query(25, le=200),
):
    stmt = scoped_lead_query(p.scope, p.id).join(Customer, Customer.id == Lead.customer_id)
    if q:
        like = f"%{q}%"
        stmt = stmt.where(or_(Lead.code.ilike(like), Customer.name.ilike(like), Customer.phone.ilike(like), Customer.email.ilike(like)))
    if stage:
        stmt = stmt.where(Lead.stage.in_(stage))
    if source:
        stmt = stmt.where(Lead.source == source)
    if customer_type:
        stmt = stmt.where(Lead.customer_type == customer_type)
    if assigned_to:
        stmt = stmt.where(Lead.assigned_to == assigned_to)
    if unassigned:
        stmt = stmt.where(Lead.assigned_to.is_(None))
    if destination_id:
        stmt = stmt.where(Lead.destination_id == destination_id)
    if created_from:
        stmt = stmt.where(Lead.created_at >= created_from)
    if created_to:
        stmt = stmt.where(Lead.created_at <= created_to)
    if follow_up:
        t = now()
        start = t.replace(hour=0, minute=0, second=0, microsecond=0)
        if follow_up == "today":
            stmt = stmt.where(Lead.next_follow_up_at >= start, Lead.next_follow_up_at < start + timedelta(days=1))
        elif follow_up == "overdue":
            stmt = stmt.where(Lead.next_follow_up_at < t, Lead.stage.notin_(["won", "lost"]))
        else:
            stmt = stmt.where(Lead.next_follow_up_at >= t)
    col_name = sort.lstrip("-")
    col = {"created_at": Lead.created_at, "next_follow_up_at": Lead.next_follow_up_at, "stage": Lead.stage,
           "code": Lead.code, "updated_at": Lead.updated_at}.get(col_name, Lead.created_at)
    stmt_sorted = stmt.order_by(col.desc().nulls_last() if sort.startswith("-") else col.asc().nulls_last())
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = db.scalars(stmt_sorted.offset((page - 1) * page_size).limit(page_size)).unique().all()
    return {"items": [lead_out(r) for r in rows], "total": total, "page": page, "page_size": page_size}


@router.get("/leads/export", tags=["Leads"])
def export_leads(db: Session = Depends(get_db), p: Principal = Depends(require("leads", "export"))):
    rows = db.scalars(scoped_lead_query(p.scope, p.id).order_by(Lead.created_at.desc())).unique().all()
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["Code", "Created", "Stage", "Source", "Customer", "Phone", "Email", "City", "Package", "Travel month",
                "Adults", "Children", "Budget", "Assigned to", "Next follow-up", "UTM source", "UTM campaign"])
    for l in rows:
        w.writerow(safe_row([l.code, l.created_at.isoformat(), l.stage, l.source, l.customer.name, l.customer.phone, l.customer.email,
                    l.customer.city, l.package.title if l.package else "", l.travel_month, l.adults, l.children, l.budget_band,
                    l.assignee.name if l.assignee else "", l.next_follow_up_at.isoformat() if l.next_follow_up_at else "",
                    l.utm_source, l.utm_campaign]))
    audit(db, actor_id=p.id, module="leads", entity="lead", entity_id=None, action="export", after={"rows": len(rows)}, ip=p.ip)
    db.commit()
    return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv",
                             headers={"Content-Disposition": "attachment; filename=apexora-leads.csv"})


@router.get("/leads/{lead_id}", response_model=LeadOut, tags=["Leads"])
def get_lead(lead_id: int, db: Session = Depends(get_db), p: Principal = Depends(require("leads", "view"))):
    return lead_out(get_lead_scoped(db, lead_id, p.scope, p.id))


@router.post("/leads", response_model=LeadOut, status_code=201, tags=["Leads"])
def create_lead(body: LeadCreate, db: Session = Depends(get_db), p: Principal = Depends(require("leads", "create")),
                idempotency_key: str | None = Depends(idempotency_header)):
    idem = Idempotency(db, scope="leads", key=idempotency_key, user_id=p.id)
    if (prior := idem.begin()) is not None:
        return lead_out(get_lead_scoped(db, prior.entity_id, "all", p.id))
    if body.customer_id:
        cust = db.get(Customer, body.customer_id)
        if cust is None:
            raise HTTPException(422, "Customer not found")
    elif body.customer:
        cust = find_or_create_customer(db, name=body.customer.name, phone=body.customer.phone,
                                       email=body.customer.email, city=body.customer.city)
    else:
        raise HTTPException(422, "Provide customer_id or customer")
    assigned = body.assigned_to if p.perms.can("leads", "assign") else p.id
    lead = Lead(code=lead_code(db), customer_id=cust.id, **body.model_dump(exclude={"customer_id", "customer", "assigned_to"}),
                assigned_to=assigned or p.id, created_by=p.id)
    if lead.package_id and not lead.destination_id:
        pkg = db.get(Package, lead.package_id)
        lead.destination_id = pkg.destination_id if pkg else None
    db.add(lead)
    db.flush()
    log_activity(db, lead, "created", f"Lead created manually ({lead.source})", user_id=p.id)
    audit(db, actor_id=p.id, module="leads", entity="lead", entity_id=lead.id, action="create", after=snapshot(lead), ip=p.ip)
    idem.finish(entity_id=lead.id)
    db.commit()
    db.refresh(lead)
    return lead_out(lead)


@router.put("/leads/{lead_id}", response_model=LeadOut, tags=["Leads"])
def update_lead(lead_id: int, body: LeadUpdate, db: Session = Depends(get_db), p: Principal = Depends(require("leads", "update"))):
    lead = get_lead_scoped(db, lead_id, p.scope, p.id)
    before = snapshot(lead)
    for k, v in body.model_dump(exclude_unset=True).items():
        if k == "customer_type" and v is None:
            continue
        setattr(lead, k, v)
    lead.updated_by = p.id
    audit(db, actor_id=p.id, module="leads", entity="lead", entity_id=lead.id, action="update", before=before, after=snapshot(lead), ip=p.ip)
    db.commit()
    db.refresh(lead)
    return lead_out(lead)


@router.post("/leads/{lead_id}/stage", response_model=LeadOut, tags=["Leads"])
def set_stage(lead_id: int, body: StageIn, db: Session = Depends(get_db), p: Principal = Depends(require("leads", "update"))):
    lead = get_lead_scoped(db, lead_id, p.scope, p.id)
    before = lead.stage
    change_stage(db, lead, body.stage, user_id=p.id, lost_reason=body.lost_reason, note=body.note)
    audit(db, actor_id=p.id, module="leads", entity="lead", entity_id=lead.id, action="stage",
          before={"stage": before}, after={"stage": body.stage}, ip=p.ip)
    db.commit()
    db.refresh(lead)
    return lead_out(lead)


@router.post("/leads/{lead_id}/assign", response_model=LeadOut, tags=["Leads"])
def assign(lead_id: int, body: AssignIn, db: Session = Depends(get_db), p: Principal = Depends(require("leads", "assign"))):
    lead = get_lead_scoped(db, lead_id, p.scope, p.id)
    if body.user_id is not None:
        u = db.get(User, body.user_id)
        if u is None or not u.is_active:
            raise HTTPException(422, "User not found or disabled")
    before = lead.assigned_to
    lead.assigned_to = body.user_id
    log_activity(db, lead, "assignment", None, user_id=p.id, meta={"from": before, "to": body.user_id})
    audit(db, actor_id=p.id, module="leads", entity="lead", entity_id=lead.id, action="assign",
          before={"assigned_to": before}, after={"assigned_to": body.user_id}, ip=p.ip)
    db.commit()
    db.refresh(lead)
    return lead_out(lead)


@router.get("/leads/{lead_id}/activities", response_model=list[ActivityOut], tags=["Leads"])
def activities(lead_id: int, db: Session = Depends(get_db), p: Principal = Depends(require("leads", "view"))):
    lead = get_lead_scoped(db, lead_id, p.scope, p.id)
    return db.scalars(select(LeadActivity).where(LeadActivity.lead_id == lead.id).order_by(LeadActivity.at.desc())).all()


@router.post("/leads/{lead_id}/activities", response_model=ActivityOut, status_code=201, tags=["Leads"])
def add_activity(lead_id: int, body: ActivityIn, db: Session = Depends(get_db), p: Principal = Depends(require("leads", "update"))):
    lead = get_lead_scoped(db, lead_id, p.scope, p.id)
    act = log_activity(db, lead, body.type, body.body, user_id=p.id)
    if body.type in ("call", "whatsapp", "email", "meeting"):
        lead.last_contacted_at = now()
        if lead.stage == "new":
            change_stage(db, lead, "contacted", user_id=p.id, lost_reason=None, note=None)
    if body.next_follow_up_at:
        lead.next_follow_up_at = body.next_follow_up_at
    db.commit()
    db.refresh(act)
    return act


# ---------- quotes ----------
@router.get("/leads/{lead_id}/quotes", response_model=list[QuoteOut], response_model_exclude_unset=True, tags=["Quotes"])
def lead_quotes(lead_id: int, db: Session = Depends(get_db), p: Principal = Depends(require("quotes", "list"))):
    lead = get_lead_scoped(db, lead_id, p.perms.scope("leads"), p.id)
    return [_quote_out(db, q, p) for q in db.scalars(select(Quote).where(Quote.lead_id == lead.id).order_by(Quote.version.desc()))]


@router.post("/leads/{lead_id}/quotes", response_model=QuoteCreated, response_model_exclude_unset=True, status_code=201, tags=["Quotes"])
def new_quote(lead_id: int, body: QuoteCreate, db: Session = Depends(get_db), p: Principal = Depends(require("quotes", "create")),
              idempotency_key: str | None = Depends(idempotency_header)):
    """With Idempotency-Key, a repeat returns the first quote including its share token (kept 24 h in the
    idempotency record, because tokens are otherwise stored only as hashes)."""
    lead = get_lead_scoped(db, lead_id, p.perms.scope("leads"), p.id)
    idem = Idempotency(db, scope=f"quote:{lead.id}", key=idempotency_key, user_id=p.id)
    if (prior := idem.begin()) is not None:
        return prior.response
    pkg = resolve_package(db, body.selection, published_only=False)
    q, token = create_quote(db, lead, pkg, body.selection, user_id=p.id, notes=body.notes,
                            adjustment=body.adjustment_paise, adjustment_label=body.adjustment_label, valid_days=body.valid_days)
    lead.package_id = lead.package_id or pkg.id
    log_activity(db, lead, "quote_created", f"Quote {q.number} created", user_id=p.id, meta={"quote_id": q.id, "total_paise": q.total_paise})
    audit(db, actor_id=p.id, module="quotes", entity="quote", entity_id=q.id, action="create", after={"number": q.number}, ip=p.ip)
    db.flush()
    db.refresh(q)
    out = _quote_out(db, q, p) | {"share_token": token, "share_url": share_url(token)}
    if idem.enabled:
        idem.finish(entity_id=q.id, response=jsonable_encoder(out))
    db.commit()
    return out


@router.get("/quotes/{quote_id}", tags=["Quotes"])
def get_quote(quote_id: int, db: Session = Depends(get_db), p: Principal = Depends(require("quotes", "view"))):
    q = db.get(Quote, quote_id)
    if q is None:
        raise HTTPException(404, "Quote not found")
    get_lead_scoped(db, q.lead_id, p.perms.scope("leads"), p.id)
    return _quote_out(db, q, p) | {"snapshot": q.snapshot}


@router.post("/quotes/{quote_id}/share-link", tags=["Quotes"])
def regenerate_link(quote_id: int, db: Session = Depends(get_db), p: Principal = Depends(require("quotes", "update"))):
    """Share tokens are stored hashed, so staff get a fresh link (old link stops working)."""
    from app.core.security import new_token, sha256
    q = db.get(Quote, quote_id)
    if q is None:
        raise HTTPException(404, "Quote not found")
    get_lead_scoped(db, q.lead_id, p.perms.scope("leads"), p.id)
    token = new_token(24)
    q.share_token_hash = sha256(token)
    db.commit()
    return {"share_token": token, "share_url": share_url(token)}


@router.post("/quotes/{quote_id}/pdf", tags=["Quotes"])
async def quote_pdf(quote_id: int, token: str, db: Session = Depends(get_db), p: Principal = Depends(require("quotes", "update"))):
    from app.core.security import sha256
    q = db.get(Quote, quote_id)
    if q is None or q.share_token_hash != sha256(token):
        raise HTTPException(404, "Quote not found or link outdated")
    get_lead_scoped(db, q.lead_id, p.perms.scope("leads"), p.id)
    if not settings.server_pdf:  # browser mode: staff open the print page and save it as PDF
        return {"pdf_url": print_url(token)}
    slug = q.snapshot.get("package", {}).get("slug", "itinerary")
    q.pdf_url = await render_quote_pdf(token, f"Apexora-{slug}-{q.number}-v{q.version}")
    db.commit()
    return {"pdf_url": q.pdf_url}


@router.post("/quotes/{quote_id}/send", tags=["Quotes"])
def send_quote(quote_id: int, token: str, bg: BackgroundTasks, db: Session = Depends(get_db),
               p: Principal = Depends(require("quotes", "update"))):
    from app.core.security import sha256
    q = db.get(Quote, quote_id)
    if q is None or q.share_token_hash != sha256(token):
        raise HTTPException(404, "Quote not found or link outdated")
    lead = get_lead_scoped(db, q.lead_id, p.perms.scope("leads"), p.id)
    link = share_url(token)
    pdf = q.pdf_url if settings.server_pdf else print_url(token)
    title = q.snapshot.get("package", {}).get("title", "your trip")
    if lead.customer.email:
        bg.add_task(send_email, lead.customer.email, f"Your Apexora itinerary — {title}",
                    f"<p>Dear {lead.customer.name},</p><p>Here is your personalised itinerary for <b>{title}</b>.</p>"
                    f"<p><a href='{link}'>View your itinerary</a>{f" · <a href='{pdf}'>Download PDF</a>" if pdf else ''}</p>"
                    f"<p>Your advisor: {p.user.name}{' · ' + p.user.phone if p.user.phone else ''}</p>")
    q.status = "sent"
    if lead.stage in ("new", "contacted", "qualified"):
        change_stage(db, lead, "quote_sent", user_id=p.id, lost_reason=None, note=f"Quote {q.number} sent")
    log_activity(db, lead, "quote_sent", f"Quote {q.number} sent", user_id=p.id, meta={"quote_id": q.id})
    db.commit()
    phone_digits = "".join(c for c in (lead.customer.phone or "") if c.isdigit())
    from urllib.parse import quote as urlq
    wa = f"https://wa.me/{phone_digits}?text=" + urlq(f"Hi {lead.customer.name}, here is your Apexora itinerary for {title}: {link}")
    return {"share_url": link, "whatsapp_url": wa, "emailed": bool(lead.customer.email)}


# ---------- customers ----------
@router.get("/customers", response_model=Page[CustomerOut], tags=["Customers"])
def list_customers(db: Session = Depends(get_db), p: Principal = Depends(require("customers", "list")),
                   q: str | None = None, page: int = Query(1, ge=1), page_size: int = Query(25, le=200)):
    stmt = select(Customer)
    if p.scope == "own":
        stmt = stmt.where(or_(Customer.owner_id == p.id, Customer.id.in_(select(Lead.customer_id).where(Lead.assigned_to == p.id))))
    if q:
        like = f"%{q}%"
        stmt = stmt.where(or_(Customer.name.ilike(like), Customer.phone.ilike(like), Customer.email.ilike(like)))
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = db.scalars(stmt.order_by(Customer.created_at.desc()).offset((page - 1) * page_size).limit(page_size)).all()
    return {"items": rows, "total": total, "page": page, "page_size": page_size}


@router.put("/customers/{customer_id}", response_model=CustomerOut, tags=["Customers"])
def update_customer(customer_id: int, body: CustomerIn, db: Session = Depends(get_db), p: Principal = Depends(require("customers", "update"))):
    c = db.get(Customer, customer_id)
    if c is None:
        raise HTTPException(404, "Customer not found")
    if p.scope == "own" and c.owner_id != p.id and not db.scalar(select(Lead.id).where(Lead.customer_id == c.id, Lead.assigned_to == p.id).limit(1)):
        raise HTTPException(404, "Customer not found")
    before = snapshot(c)
    data = body.model_dump()
    data["phone"] = normalize_phone(data.get("phone")) or data.get("phone")
    for k, v in data.items():
        setattr(c, k, v)
    audit(db, actor_id=p.id, module="customers", entity="customer", entity_id=c.id, action="update", before=before, after=snapshot(c), ip=p.ip)
    db.commit()
    return c
