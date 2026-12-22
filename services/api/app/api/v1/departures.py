"""R27 ERP 'Fixed departures': every departure across packages, inline seat/status edits."""
from datetime import date

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.audit import audit, snapshot
from app.core.permissions import Principal, require
from app.db.session import get_db
from app.models import Departure, Package
from app.schemas.catalogue import DeparturePatch, DepartureRow
from app.schemas.common import Page
from app.services.departures import departure_row, list_departures, patch_departure
from app.services.notify import revalidate

router = APIRouter(prefix="/departures", tags=["Fixed departures"])


@router.get("", response_model=Page[DepartureRow])
def departures(db: Session = Depends(get_db), _: Principal = Depends(require("packages", "list")),
               package_id: int | None = None, destination_id: int | None = None,
               date_from: date | None = None, date_to: date | None = None, include_past: bool = False,
               page: int = Query(1, ge=1), page_size: int = Query(100, ge=1, le=500)):
    return list_departures(db, package_id=package_id, destination_id=destination_id, date_from=date_from,
                           date_to=date_to, include_past=include_past, page=page, page_size=page_size)


@router.patch("/{departure_id}", response_model=DepartureRow)
def update_departure(departure_id: int, body: DeparturePatch, bg: BackgroundTasks, db: Session = Depends(get_db),
                     p: Principal = Depends(require("packages", "update"))):
    dep = db.get(Departure, departure_id)
    if dep is None:
        raise HTTPException(404, "Departure not found")
    pkg = db.get(Package, dep.package_id)
    before = snapshot(dep)
    patch_departure(db, dep, body)
    pkg.updated_by = p.id
    audit(db, actor_id=p.id, module="packages", entity="departure", entity_id=dep.id, action="update",
          before=before, after=snapshot(dep), ip=p.ip)
    db.commit()
    if pkg.status == "published" and pkg.visibility == "public":
        bg.add_task(revalidate, ["packages", "departures", f"package:{pkg.slug}"])
    return departure_row(dep, pkg)
