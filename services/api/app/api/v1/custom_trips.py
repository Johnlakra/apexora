"""R32 lead detail -> 'Custom trip': private package for one customer, then quote it as usual."""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.audit import audit, snapshot
from app.core.idempotency import Idempotency, idempotency_header
from app.core.permissions import Principal, get_principal
from app.db.session import get_db
from app.models import Package
from app.schemas.catalogue import CustomPackageIn, CustomPackageOut
from app.services.crm import get_lead_scoped, log_activity
from app.services.custom_trips import create_custom_package

router = APIRouter(tags=["Packages"])


def require_custom_trip(principal: Principal = Depends(get_principal)) -> Principal:
    """packages:create, with a message Ankita's team can act on (the matrix is unchanged)."""
    if not principal.perms.can("packages", "create"):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Ask an admin to create custom trips")
    return principal


@router.post("/leads/{lead_id}/custom-package", response_model=CustomPackageOut, status_code=201)
def custom_package(lead_id: int, body: CustomPackageIn, db: Session = Depends(get_db),
                   p: Principal = Depends(require_custom_trip),
                   idempotency_key: str | None = Depends(idempotency_header)):
    if not p.perms.can("leads", "view"):
        raise HTTPException(404, "Lead not found")
    lead = get_lead_scoped(db, lead_id, p.perms.scope("leads"), p.id)
    idem = Idempotency(db, scope=f"custom_package:{lead.id}", key=idempotency_key, user_id=p.id)
    if (prior := idem.begin()) is not None:
        pkg = db.get(Package, prior.entity_id)
        if pkg is None:
            raise HTTPException(409, "This custom trip was already created and has since been deleted")
    else:
        pkg = create_custom_package(db, lead, body.from_package_id, p.id)
        lead.package_id = pkg.id  # the quote builder preselects the custom trip, not the original
        lead.destination_id = lead.destination_id or pkg.destination_id
        lead.updated_by = p.id
        log_activity(db, lead, "note", f"Custom trip created: {pkg.title}", user_id=p.id,
                     meta={"package_id": pkg.id, "from_package_id": body.from_package_id})
        audit(db, actor_id=p.id, module="packages", entity="package", entity_id=pkg.id, action="custom_trip",
              after=snapshot(pkg) | {"lead_id": lead.id, "from_package_id": body.from_package_id}, ip=p.ip)
        idem.finish(entity_id=pkg.id)
        db.commit()
    return {"package_id": pkg.id, "slug": pkg.slug, "title": pkg.title, "visibility": pkg.visibility}
