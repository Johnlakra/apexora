"""Cross-cutting tables that are not business data."""
from datetime import datetime

from sqlalchemy import BigInteger, DateTime, Integer, String, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, IdMixin


class IdempotencyRecord(IdMixin, Base):
    """R25: remembers (user, scope, Idempotency-Key) -> created entity for 24 h so a double-click or a retried
    request returns the first result instead of creating a duplicate. user_id 0 = public website."""

    __tablename__ = "idempotency_record"
    __table_args__ = (UniqueConstraint("user_id", "scope", "key", name="uq_idempotency_record_user_scope_key"),)
    user_id: Mapped[int] = mapped_column(BigInteger, default=0)
    scope: Mapped[str] = mapped_column(String(80))
    key: Mapped[str] = mapped_column(String(100))
    entity_id: Mapped[int | None] = mapped_column(BigInteger, index=True)
    status_code: Mapped[int] = mapped_column(Integer, default=201)
    response: Mapped[dict | None] = mapped_column(JSONB)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), index=True)
