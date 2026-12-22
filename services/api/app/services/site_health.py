"""GET /v1/site/health: what the ERP should warn Ankita about (R28 hidden testimonials, R24 storage)."""
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.storage import provider_name
from app.models import Page, Testimonial
from app.services.notify import last_revalidate

WATCHED_SECTIONS = ("testimonials", "traveller_moments", "offers")


def section_state(page: Page | None, section_type: str) -> str:
    """'visible' | 'hidden' | 'missing' for a section type on a page."""
    if page is None:
        return "missing"
    found = [s for s in page.sections if s.type == section_type]
    if not found:
        return "missing"
    return "visible" if any(s.is_visible for s in found) else "hidden"


def site_health(db: Session) -> dict:
    home = db.scalar(select(Page).where(Page.slug == "home"))
    published = db.scalar(select(func.count(Testimonial.id)).where(Testimonial.is_published.is_(True))) or 0
    with_photos = db.scalar(select(func.count(Testimonial.id)).where(
        Testimonial.is_published.is_(True), func.cardinality(Testimonial.photos) > 0)) or 0
    sections = {t: section_state(home, t) for t in WATCHED_SECTIONS}
    warnings = []
    if home is None or not home.is_published:
        warnings.append({"code": "HOME_UNPUBLISHED", "message": "The homepage is not published."})
    if sections["testimonials"] != "visible":
        warnings.append({"code": "TESTIMONIALS_SECTION_" + sections["testimonials"].upper(),
                         "message": "Published reviews will not appear on the homepage until the Testimonials section is "
                                    + ("shown again (Website › Pages › Home)." if sections["testimonials"] == "hidden"
                                       else "added (Website › Pages › Home › Add section).")})
    if published == 0:
        warnings.append({"code": "NO_PUBLISHED_TESTIMONIALS", "message": "No review is published yet."})
    if provider_name() == "local" and settings.is_prod:
        warnings.append({"code": "UPLOADS_NOT_PERSISTENT",
                         "message": "Uploads are saved on the server disk and vanish when it restarts. Add the Cloudinary keys."})
    reval = last_revalidate()
    if reval["ok"] is False:
        warnings.append({"code": "WEBSITE_REFRESH_FAILED", "message": f"The last website refresh failed ({reval['error']})."})
    return {
        "homepage": {"exists": home is not None, "is_published": bool(home and home.is_published),
                     "page_id": home.id if home else None, "sections": sections},
        "testimonials": {"published": published, "with_photos": with_photos},
        "storage": {"provider": provider_name(), "persistent": provider_name() == "cloudinary"},
        "revalidation": reval,
        "warnings": warnings,
    }
