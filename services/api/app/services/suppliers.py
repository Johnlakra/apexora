"""R30 suppliers, supplier quotes per lead, and cost/margin on customer quotes."""
import csv
import io
from datetime import datetime, timezone
from decimal import ROUND_HALF_UP, Decimal

from fastapi import HTTPException
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.csv_safe import safe_row
from app.core.utils import normalize_phone
from app.models import Quote, Supplier, SupplierQuote
from app.schemas.suppliers import SupplierQuoteIn, SupplierQuotePatch


def cost_inr_paise(amount_minor: int | None, currency: str, fx_rate: float | Decimal) -> int | None:
    """amount_minor is 1/100 of the currency unit, so for INR it already is paise; others multiply by the rate."""
    if amount_minor is None:
        return None
    if currency == "INR":
        return int(amount_minor)
    value = Decimal(amount_minor) * Decimal(str(fx_rate))
    return int(value.quantize(Decimal(1), rounding=ROUND_HALF_UP))


def prepare_supplier(db: Session, data: dict) -> dict:
    for key in ("phone", "whatsapp"):
        if data.get(key):
            data[key] = normalize_phone(data[key]) or data[key]
    if data.get("email"):
        data["email"] = str(data["email"]).lower()
    return data


def supplier_page(db: Session, *, q: str | None, destination: str | None, type_: str | None,
                  is_active: bool | None, page: int, page_size: int) -> dict:
    stmt = select(Supplier)
    if q:
        like = f"%{q}%"
        stmt = stmt.where(or_(Supplier.name.ilike(like), Supplier.contact_name.ilike(like), Supplier.email.ilike(like),
                              Supplier.phone.ilike(like), func.array_to_string(Supplier.destinations, " | ").ilike(like)))
    if destination:
        # unnest() keeps it a real "array contains" match (no substring hits like "Bali" in "Balinese")
        dest = func.unnest(Supplier.destinations).table_valued("d").render_derived()
        stmt = stmt.where(select(1).select_from(dest).where(func.lower(dest.c.d) == destination.strip().lower()).exists())
    if type_:
        stmt = stmt.where(Supplier.type == type_)
    if is_active is not None:
        stmt = stmt.where(Supplier.is_active.is_(is_active))
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = db.scalars(stmt.order_by(Supplier.name).offset((page - 1) * page_size).limit(page_size)).all()
    return {"items": rows, "total": total, "page": page, "page_size": page_size}


def get_supplier(db: Session, supplier_id: int) -> Supplier:
    s = db.get(Supplier, supplier_id)
    if s is None:
        raise HTTPException(422, "Supplier not found")
    return s


def _apply(sq: SupplierQuote, data: dict) -> None:
    for k, v in data.items():
        setattr(sq, k, v)
    if sq.currency == "INR":
        sq.fx_rate = Decimal(1)
    sq.cost_inr_paise = cost_inr_paise(sq.amount_minor, sq.currency, sq.fx_rate)
    now = datetime.now(timezone.utc)
    if sq.status in ("received", "selected") and sq.received_at is None:
        sq.received_at = now
    if sq.requested_at is None:
        sq.requested_at = now


def create_supplier_quote(db: Session, lead_id: int, body: SupplierQuoteIn, user_id: int) -> SupplierQuote:
    get_supplier(db, body.supplier_id)
    sq = SupplierQuote(lead_id=lead_id, created_by=user_id)
    data = body.model_dump()
    data["fx_rate"] = Decimal(str(data["fx_rate"]))
    _apply(sq, data)
    db.add(sq)
    db.flush()
    if sq.status == "selected":
        reject_siblings(db, sq)
    return sq


def update_supplier_quote(db: Session, sq: SupplierQuote, body: SupplierQuotePatch, user_id: int) -> None:
    data = body.model_dump(exclude_unset=True)
    for key in ("supplier_id", "service", "status", "currency", "fx_rate"):
        if key in data and data[key] is None:
            raise HTTPException(422, f"{key} cannot be empty")
    if "supplier_id" in data:
        get_supplier(db, data["supplier_id"])
    if "fx_rate" in data:
        data["fx_rate"] = Decimal(str(data["fx_rate"]))
    _apply(sq, data)
    sq.updated_by = user_id
    db.flush()
    if sq.status == "selected":
        reject_siblings(db, sq)


def reject_siblings(db: Session, chosen: SupplierQuote) -> list[int]:
    """Selecting one supplier quote rejects the others for the same lead + service (case-insensitive)."""
    others = db.scalars(select(SupplierQuote).where(
        SupplierQuote.lead_id == chosen.lead_id, SupplierQuote.id != chosen.id,
        func.lower(SupplierQuote.service) == chosen.service.lower(), SupplierQuote.status != "rejected")).all()
    for o in others:
        o.status = "rejected"
    db.flush()
    return [o.id for o in others]


def select_quote(db: Session, sq: SupplierQuote, user_id: int) -> list[int]:
    sq.status = "selected"
    sq.updated_by = user_id
    if sq.received_at is None:
        sq.received_at = datetime.now(timezone.utc)
    db.flush()
    return reject_siblings(db, sq)


def selected_cost(db: Session, lead_id: int) -> int | None:
    return db.scalar(select(func.sum(SupplierQuote.cost_inr_paise)).where(
        SupplierQuote.lead_id == lead_id, SupplierQuote.status == "selected"))


def cost_fields(db: Session, q: Quote) -> dict:
    """Your cost / margin for a customer quote. Margin is on the pre-tax selling price (subtotal), because GST/TCS
    collected from the customer is not revenue. Only call this for users with suppliers:view."""
    if q.cost_override_paise is not None:
        cost, source = q.cost_override_paise, "manual"
    else:
        cost, source = selected_cost(db, q.lead_id), "suppliers"
    selling = int((q.price_breakdown or {}).get("subtotal_paise", q.total_paise))
    if cost is None:
        return {"cost_paise": None, "margin_paise": None, "cost_source": None, "selling_paise": selling}
    return {"cost_paise": int(cost), "margin_paise": selling - int(cost), "cost_source": source, "selling_paise": selling}


def suppliers_csv(rows: list[Supplier]) -> str:
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["Name", "Type", "Destinations", "Contact", "Phone", "WhatsApp", "Email", "GSTIN", "Payment terms",
                "Rating", "Active", "Notes"])
    for s in rows:
        w.writerow(safe_row([s.name, s.type, ", ".join(s.destinations or []), s.contact_name, s.phone, s.whatsapp,
                             s.email, s.gstin, s.payment_terms, s.rating or "", "yes" if s.is_active else "no", s.notes]))
    return buf.getvalue()
