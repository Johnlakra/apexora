"""R30 supplier directory + supplier quotes per lead (replaces Ankita's Excel)."""
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.crud import crud_router
from app.core.audit import audit, snapshot
from app.core.idempotency import Idempotency, idempotency_header
from app.core.permissions import Principal, require
from app.db.session import get_db
from app.models import Quote, Supplier, SupplierQuote
from app.schemas.common import Page
from app.schemas.suppliers import (
    SUPPLIER_TYPE_RE, QuoteCostIn, SupplierIn, SupplierOut, SupplierQuoteIn, SupplierQuoteOut, SupplierQuotePatch,
)
from app.services.crm import get_lead_scoped
from app.services.suppliers import (
    cost_fields, create_supplier_quote, prepare_supplier, select_quote, supplier_page, suppliers_csv,
    update_supplier_quote,
)

router = APIRouter()


@router.get("/suppliers/export", tags=["Suppliers"])
def export_suppliers(db: Session = Depends(get_db), p: Principal = Depends(require("suppliers", "export"))):
    rows = db.scalars(select(Supplier).order_by(Supplier.name)).all()
    audit(db, actor_id=p.id, module="suppliers", entity="supplier", entity_id=None, action="export", after={"rows": len(rows)}, ip=p.ip)
    db.commit()
    return StreamingResponse(iter([suppliers_csv(rows)]), media_type="text/csv",
                             headers={"Content-Disposition": "attachment; filename=apexora-suppliers.csv"})


@router.get("/suppliers", response_model=Page[SupplierOut], tags=["Suppliers"])
def list_suppliers(db: Session = Depends(get_db), _: Principal = Depends(require("suppliers", "list")),
                   q: str | None = None, destination: str | None = None,
                   type: str | None = Query(None, pattern=SUPPLIER_TYPE_RE), is_active: bool | None = None,
                   page: int = Query(1, ge=1), page_size: int = Query(50, ge=1, le=500)):
    """`q` searches name, contact, email, phone and destinations; `destination` = suppliers serving it
    (case-insensitive exact match on one of their destinations, e.g. "Bali")."""
    return supplier_page(db, q=q, destination=destination, type_=type, is_active=is_active, page=page, page_size=page_size)


router.include_router(crud_router(prefix="/suppliers", tag="Suppliers", model=Supplier, in_schema=SupplierIn,
                                  out_schema=SupplierOut, module="suppliers", search=("name", "contact_name", "email"),
                                  order_by="name", filters=("type", "is_active"), prepare=prepare_supplier,
                                  include_list=False))


def _lead_for(db: Session, p: Principal, lead_id: int):
    return get_lead_scoped(db, lead_id, p.perms.scope("leads"), p.id)


def _sq_scoped(db: Session, p: Principal, sq_id: int) -> SupplierQuote:
    sq = db.get(SupplierQuote, sq_id)
    if sq is None:
        raise HTTPException(404, "Supplier quote not found")
    _lead_for(db, p, sq.lead_id)  # 404 when the lead is outside the caller's scope
    return sq


@router.get("/leads/{lead_id}/supplier-quotes", response_model=list[SupplierQuoteOut], tags=["Suppliers"])
def lead_supplier_quotes(lead_id: int, db: Session = Depends(get_db), p: Principal = Depends(require("suppliers", "list"))):
    lead = _lead_for(db, p, lead_id)
    return db.scalars(select(SupplierQuote).where(SupplierQuote.lead_id == lead.id)
                      .order_by(SupplierQuote.service, SupplierQuote.created_at)).all()


@router.post("/leads/{lead_id}/supplier-quotes", response_model=SupplierQuoteOut, status_code=201, tags=["Suppliers"])
def add_supplier_quote(lead_id: int, body: SupplierQuoteIn, db: Session = Depends(get_db),
                       p: Principal = Depends(require("suppliers", "create")),
                       idempotency_key: str | None = Depends(idempotency_header)):
    lead = _lead_for(db, p, lead_id)
    idem = Idempotency(db, scope=f"supplier_quote:{lead.id}", key=idempotency_key, user_id=p.id)
    if (prior := idem.begin()) is not None:
        return _sq_scoped(db, p, prior.entity_id)
    sq = create_supplier_quote(db, lead.id, body, p.id)
    audit(db, actor_id=p.id, module="suppliers", entity="supplier_quote", entity_id=sq.id, action="create", after=snapshot(sq), ip=p.ip)
    idem.finish(entity_id=sq.id)
    db.commit()
    db.refresh(sq)
    return sq


@router.patch("/supplier-quotes/{sq_id}", response_model=SupplierQuoteOut, tags=["Suppliers"])
def edit_supplier_quote(sq_id: int, body: SupplierQuotePatch, db: Session = Depends(get_db),
                        p: Principal = Depends(require("suppliers", "update"))):
    sq = _sq_scoped(db, p, sq_id)
    before = snapshot(sq)
    update_supplier_quote(db, sq, body, p.id)
    audit(db, actor_id=p.id, module="suppliers", entity="supplier_quote", entity_id=sq.id, action="update",
          before=before, after=snapshot(sq), ip=p.ip)
    db.commit()
    db.refresh(sq)
    return sq


@router.post("/supplier-quotes/{sq_id}/select", response_model=list[SupplierQuoteOut], tags=["Suppliers"])
def choose_supplier_quote(sq_id: int, db: Session = Depends(get_db), p: Principal = Depends(require("suppliers", "update"))):
    """Mark this rate as chosen; other quotes for the same service on the lead become rejected.
    Returns all supplier quotes of the lead."""
    sq = _sq_scoped(db, p, sq_id)
    before = snapshot(sq)
    rejected = select_quote(db, sq, p.id)
    audit(db, actor_id=p.id, module="suppliers", entity="supplier_quote", entity_id=sq.id, action="select",
          before=before, after=snapshot(sq) | {"rejected_ids": rejected}, ip=p.ip)
    db.commit()
    return db.scalars(select(SupplierQuote).where(SupplierQuote.lead_id == sq.lead_id)
                      .order_by(SupplierQuote.service, SupplierQuote.created_at)).all()


@router.delete("/supplier-quotes/{sq_id}", status_code=204, tags=["Suppliers"])
def delete_supplier_quote(sq_id: int, db: Session = Depends(get_db), p: Principal = Depends(require("suppliers", "delete"))):
    sq = _sq_scoped(db, p, sq_id)
    audit(db, actor_id=p.id, module="suppliers", entity="supplier_quote", entity_id=sq.id, action="delete", before=snapshot(sq), ip=p.ip)
    db.delete(sq)
    db.commit()


@router.put("/quotes/{quote_id}/cost", tags=["Suppliers"])
def set_quote_cost(quote_id: int, body: QuoteCostIn, db: Session = Depends(get_db),
                   p: Principal = Depends(require("suppliers", "update"))):
    """Manual 'Your cost' for a customer quote (null = use the sum of selected supplier quotes)."""
    q = db.get(Quote, quote_id)
    if q is None:
        raise HTTPException(404, "Quote not found")
    _lead_for(db, p, q.lead_id)
    before = {"cost_override_paise": q.cost_override_paise}
    q.cost_override_paise = body.cost_paise
    audit(db, actor_id=p.id, module="suppliers", entity="quote", entity_id=q.id, action="cost",
          before=before, after={"cost_override_paise": body.cost_paise}, ip=p.ip)
    db.commit()
    return {"quote_id": q.id, **cost_fields(db, q)}
