from datetime import datetime, timezone

import phonenumbers
from slugify import slugify as _slugify
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Counter


def slugify(text: str) -> str:
    return _slugify(text, max_length=200)


def normalize_phone(raw: str | None, default_region: str = "IN") -> str | None:
    if not raw:
        return None
    try:
        num = phonenumbers.parse(raw, default_region)
        if not phonenumbers.is_possible_number(num):
            return None
        return phonenumbers.format_number(num, phonenumbers.PhoneNumberFormat.E164)
    except phonenumbers.NumberParseException:
        return None


def next_counter(db: Session, key: str) -> int:
    """Row-locked counter; safe under concurrent requests."""
    row = db.scalar(select(Counter).where(Counter.key == key).with_for_update())
    if row is None:
        row = Counter(key=key, value=0)
        db.add(row)
        db.flush()
        row = db.scalar(select(Counter).where(Counter.key == key).with_for_update())
    row.value += 1
    db.flush()
    return row.value


def lead_code(db: Session) -> str:
    year = datetime.now(timezone.utc).year
    n = next_counter(db, f"lead-{year}")
    return f"APX-{year}-{n:04d}"


def rupees(paise: int | None) -> str:
    if paise is None:
        return "-"
    r = round(paise / 100)
    s = str(abs(r))
    if len(s) > 3:
        head, tail = s[:-3], s[-3:]
        parts = []
        while len(head) > 2:
            parts.insert(0, head[-2:])
            head = head[:-2]
        if head:
            parts.insert(0, head)
        s = ",".join(parts) + "," + tail
    return ("-" if r < 0 else "") + "₹" + s
