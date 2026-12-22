"""R27 fixed departures + R28 reviews for the website."""
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.catalogue import PublicDeparture
from app.schemas.common import Page
from app.schemas.content import PublicTestimonial
from app.services import testimonials as reviews
from app.services.departures import public_departures

router = APIRouter(prefix="/public", tags=["Public website"])


@router.get("/departures", response_model=list[PublicDeparture])
def departures(db: Session = Depends(get_db), destination: str | None = None,
               month: str | None = Query(None, pattern=r"^\d{4}-\d{2}$"),
               trip_type: str | None = Query(None, pattern="^(group|private|fit)$"),
               limit: int = Query(200, ge=1, le=500)):
    """Upcoming dated departures across published public packages, soonest first."""
    return public_departures(db, destination=destination, month=month, trip_type=trip_type, limit=limit)


@router.get("/testimonials", response_model=Page[PublicTestimonial])
def testimonials(db: Session = Depends(get_db), package: str | None = None, destination: str | None = None,
                 with_photos: bool = False, page: int = Query(1, ge=1), page_size: int = Query(12, ge=1, le=60)):
    return reviews.public_page(db, package=package, destination=destination, with_photos=with_photos,
                               page=page, page_size=page_size)
