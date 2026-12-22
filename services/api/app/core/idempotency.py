"""Idempotency-Key handling for create endpoints (R25).

Why a DB table and not an in-process dict: Render restarts the free instance often and uvicorn may run more
than one worker, so an in-memory store would forget keys exactly when retries happen (cold start -> slow
first request -> user clicks again). The unique index on (user_id, scope, key) also makes two *concurrent*
requests with the same key safe: the second INSERT waits for the first transaction and then fails, after
which we read the first request's result. Records live 24 h and are purged opportunistically.

Usage in an endpoint:
    idem = Idempotency(db, scope="leads", key=idempotency_key, user_id=p.id)
    if (prior := idem.begin()) is not None:
        return <rebuild output from prior.entity_id or prior.response>
    ...create obj...
    idem.finish(entity_id=obj.id)
    db.commit()
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import Header, HTTPException
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import IdempotencyRecord

TTL = timedelta(hours=24)
MAX_KEY_LEN = 100
PUBLIC_USER = 0


def idempotency_header(idempotency_key: str | None = Header(None, alias="Idempotency-Key")) -> str | None:
    """FastAPI dependency: the optional Idempotency-Key header (documented in OpenAPI)."""
    return clean_key(idempotency_key)


def clean_key(key: str | None) -> str | None:
    if key is None:
        return None
    key = key.strip()
    if not key:
        return None
    if len(key) > MAX_KEY_LEN:
        raise HTTPException(422, f"Idempotency-Key must be at most {MAX_KEY_LEN} characters")
    return key


def purge_expired(db: Session) -> int:
    """Delete records older than TTL (they may hold a one-time quote share token in plain text)."""
    cutoff = datetime.now(timezone.utc) - TTL
    result = db.execute(delete(IdempotencyRecord).where(IdempotencyRecord.created_at < cutoff))
    db.commit()
    return result.rowcount or 0


class Idempotency:
    def __init__(self, db: Session, *, scope: str, key: str | None, user_id: int | None):
        self.db = db
        self.scope = scope
        self.key = key
        self.user_id = user_id or PUBLIC_USER
        self.record: IdempotencyRecord | None = None

    @property
    def enabled(self) -> bool:
        return self.key is not None

    def _find(self) -> IdempotencyRecord | None:
        return self.db.scalar(select(IdempotencyRecord).where(
            IdempotencyRecord.user_id == self.user_id, IdempotencyRecord.scope == self.scope,
            IdempotencyRecord.key == self.key))

    def begin(self) -> IdempotencyRecord | None:
        """Return the finished record of an earlier identical request, or claim the key and return None."""
        if not self.enabled:
            return None
        cutoff = datetime.now(timezone.utc) - TTL
        self.db.execute(delete(IdempotencyRecord).where(IdempotencyRecord.created_at < cutoff))
        prior = self._find()
        if prior is not None:
            return self._finished_or_conflict(prior)
        rec = IdempotencyRecord(user_id=self.user_id, scope=self.scope, key=self.key)
        try:
            with self.db.begin_nested():
                self.db.add(rec)
                self.db.flush()
        except IntegrityError:  # a concurrent request with the same key committed first
            prior = self._find()
            if prior is None:
                raise HTTPException(409, "This request is already being processed. Please wait a moment.")
            return self._finished_or_conflict(prior)
        self.record = rec
        return None

    @staticmethod
    def _finished_or_conflict(prior: IdempotencyRecord) -> IdempotencyRecord:
        if prior.entity_id is None and prior.response is None:
            raise HTTPException(409, "This request is already being processed. Please wait a moment.")
        return prior

    def finish(self, *, entity_id: int | None = None, response: dict | None = None, status_code: int = 201) -> None:
        if self.record is None:
            return
        self.record.entity_id = entity_id
        self.record.response = response
        self.record.status_code = status_code
        self.db.flush()
