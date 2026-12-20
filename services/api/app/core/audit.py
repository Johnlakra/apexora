from datetime import datetime, timezone
from typing import Any

from sqlalchemy import inspect
from sqlalchemy.orm import Session

from app.models import AuditLog

_SKIP = {"password_hash"}


def snapshot(obj: Any) -> dict | None:
    if obj is None:
        return None
    out = {}
    for col in inspect(obj).mapper.column_attrs:
        if col.key in _SKIP:
            continue
        v = getattr(obj, col.key)
        if isinstance(v, (datetime,)):
            v = v.isoformat()
        elif hasattr(v, "isoformat"):
            v = v.isoformat()
        elif not isinstance(v, (str, int, float, bool, list, dict, type(None))):
            v = str(v)
        out[col.key] = v
    return out


def audit(db: Session, *, actor_id: int | None, module: str, entity: str, entity_id: Any, action: str,
          before: dict | None = None, after: dict | None = None, ip: str | None = None) -> None:
    db.add(AuditLog(
        actor_user_id=actor_id, module=module, entity=entity,
        entity_id=None if entity_id is None else str(entity_id), action=action,
        before=before, after=after, ip=ip, at=datetime.now(timezone.utc),
    ))
