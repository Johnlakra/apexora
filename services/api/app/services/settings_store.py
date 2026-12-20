from sqlalchemy.orm import Session
from app.models import SiteSetting

DEFAULTS: dict[str, dict] = {
    "company": {
        "name": "Apexora Holidays", "legal_name": "", "tagline": "Aspire to create memorable experience.",
        "logo_url": "/brand/logo.png", "mark_url": "/brand/mark.png", "gstin": "", "established": "2027",
    },
    "contact": {
        "phone": "", "whatsapp": "", "email": "", "address": "", "city": "", "hours": "Mon–Sat, 10:00–19:00",
        "whatsapp_text": "Hi Apexora! I'd like to plan a trip.",
    },
    "social": {"instagram": "", "facebook": "", "youtube": "", "linkedin": ""},
    "pricing": {"gst_percent": 0, "tcs_percent": 2, "quote_valid_days": 7, "show_emi": False},
    "lead_assignment": {"mode": "round_robin", "user_ids": [], "last_index": -1},
    "seo": {"default_title": "Apexora Holidays — Premium international & India tour packages",
            "default_description": "Handcrafted holidays to Europe, Vietnam, Bali, Dubai, Japan, Kerala, Kashmir and Char Dham with Indian meals and expert tour managers."},
    "analytics": {"ga4_id": "", "meta_pixel_id": ""},
}


def get_setting(db: Session, key: str) -> dict:
    row = db.get(SiteSetting, key)
    base = dict(DEFAULTS.get(key, {}))
    if row:
        base.update(row.value or {})
    return base


def set_setting(db: Session, key: str, value: dict, user_id: int | None) -> dict:
    row = db.get(SiteSetting, key)
    if row is None:
        row = SiteSetting(key=key, value=value, created_by=user_id, updated_by=user_id)
        db.add(row)
    else:
        row.value = value
        row.updated_by = user_id
    db.flush()
    return get_setting(db, key)


def all_public_settings(db: Session) -> dict:
    return {k: get_setting(db, k) for k in ("company", "contact", "social", "seo", "analytics")} | {
        "pricing": {k: v for k, v in get_setting(db, "pricing").items() if k in ("show_emi", "tcs_percent", "gst_percent")}
    }
