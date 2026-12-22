"""Website-facing package detail payload, shared by the public slug endpoint and the staff draft preview."""
from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Faq, Package
from app.schemas.catalogue import PackageOut
from app.services import testimonials as reviews
from app.services.catalogue import package_full
from app.services.departures import effective_status, seats_left


def public_package_detail(db: Session, pkg: Package) -> dict:
    data = package_full(pkg)
    today = date.today()
    upcoming = [d for d in data["departures"] if d.status != "closed" and d.start_date >= today]
    data["departures"] = upcoming
    faqs = [{"question": f.question, "answer": f.answer} for f in db.scalars(
        select(Faq).where(Faq.scope == "package", Faq.ref_id == pkg.id, Faq.is_published.is_(True)).order_by(Faq.sort_order))]
    data["faqs"] = faqs
    out = PackageOut.model_validate(data).model_dump(mode="json")
    out.pop("policy_set_id", None)
    out.pop("brochure_url", None)  # exposed as brochure_image only when the uploaded brochure is in use
    out["faqs"] = faqs
    by_id = {d.id: d for d in upcoming}
    for d in out["departures"]:  # computed seat info for the website (R27)
        dep = by_id.get(d.get("id"))
        if dep is not None:
            d["seats_left"] = seats_left(dep)
            d["status"] = effective_status(dep)
        d.pop("seats_booked", None)
    out["testimonials"] = reviews.for_package(db, pkg.id)
    return out
