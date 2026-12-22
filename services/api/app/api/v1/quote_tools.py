"""ERP QuoteBuilder helpers."""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.permissions import Principal, get_principal
from app.db.session import get_db
from app.schemas.crm import SelectionIn
from app.services.crm import price_selection, resolve_package

router = APIRouter(tags=["Quotes"])


def require_quote_preview(principal: Principal = Depends(get_principal)) -> Principal:
    """Anyone who can build quotes or work leads may preview prices (either permission is enough)."""
    if not (principal.perms.can("quotes", "create") or principal.perms.can("quotes", "view")
            or principal.perms.can("leads", "view")):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Missing permission quotes:view or leads:view")
    return principal


@router.post("/quotes/preview")
def preview_quote(sel: SelectionIn, db: Session = Depends(get_db), _: Principal = Depends(require_quote_preview)):
    """Authoritative price breakdown for a selection, same shape as POST /public/price-quote, but also for draft
    and private (custom trip) packages. Nothing is saved."""
    pkg = resolve_package(db, sel, published_only=False)
    return price_selection(db, pkg, sel)
