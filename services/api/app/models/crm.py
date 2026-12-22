import uuid as uuid_lib
from datetime import date, datetime
from sqlalchemy import BigInteger, Date, DateTime, ForeignKey, Integer, SmallInteger, String, Text
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.db.base import AuthorMixin, Base, IdMixin, TimestampMixin

LEAD_STAGES = ["new", "contacted", "qualified", "quote_sent", "negotiation", "booking_requested", "won", "lost", "on_hold", "future_trip"]
LEAD_SOURCES = ["website_form", "package_pdf", "callback", "whatsapp", "instagram", "facebook", "google_ads", "referral", "walk_in", "phone", "other"]


class Customer(IdMixin, TimestampMixin, AuthorMixin, Base):
    __tablename__ = "customer"
    name: Mapped[str] = mapped_column(String(150))
    phone: Mapped[str | None] = mapped_column(String(20), index=True)
    email: Mapped[str | None] = mapped_column(String(254), index=True)
    city: Mapped[str | None] = mapped_column(String(120))
    notes: Mapped[str | None] = mapped_column(Text)
    owner_id: Mapped[int | None] = mapped_column(ForeignKey("app_user.id"), index=True)


class Lead(IdMixin, TimestampMixin, AuthorMixin, Base):
    __tablename__ = "lead"
    code: Mapped[str] = mapped_column(String(20), unique=True)
    customer_id: Mapped[int] = mapped_column(ForeignKey("customer.id"), index=True)
    package_id: Mapped[int | None] = mapped_column(ForeignKey("package.id"), index=True)
    destination_id: Mapped[int | None] = mapped_column(ForeignKey("destination.id"), index=True)
    source: Mapped[str] = mapped_column(String(20), default="website_form", index=True)
    utm_source: Mapped[str | None] = mapped_column(String(120))
    utm_medium: Mapped[str | None] = mapped_column(String(120))
    utm_campaign: Mapped[str | None] = mapped_column(String(160))
    referrer_url: Mapped[str | None] = mapped_column(String(800))
    landing_url: Mapped[str | None] = mapped_column(String(800))
    travel_month: Mapped[str | None] = mapped_column(String(7))  # YYYY-MM
    travel_date: Mapped[date | None] = mapped_column(Date)
    adults: Mapped[int] = mapped_column(SmallInteger, default=2)
    children: Mapped[int] = mapped_column(SmallInteger, default=0)
    child_ages: Mapped[list[int]] = mapped_column(ARRAY(SmallInteger), default=list)
    budget_band: Mapped[str | None] = mapped_column(String(40))
    message: Mapped[str | None] = mapped_column(Text)
    stage: Mapped[str] = mapped_column(String(20), default="new", index=True)
    lost_reason: Mapped[str | None] = mapped_column(String(200))
    assigned_to: Mapped[int | None] = mapped_column(ForeignKey("app_user.id"), index=True)
    next_follow_up_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), index=True)
    last_contacted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    consent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    ip: Mapped[str | None] = mapped_column(String(64))
    customer_type: Mapped[str] = mapped_column(String(5), default="b2c", server_default="b2c")  # b2c | b2b
    idempotency_key: Mapped[str | None] = mapped_column(String(100), unique=True)  # R25 website double-submit guard

    customer = relationship("Customer", lazy="joined")
    package = relationship("Package", lazy="joined")
    destination = relationship("Destination", lazy="joined")
    assignee = relationship("User", lazy="joined", foreign_keys=[assigned_to])


class LeadActivity(IdMixin, Base):
    __tablename__ = "lead_activity"
    lead_id: Mapped[int] = mapped_column(ForeignKey("lead.id", ondelete="CASCADE"), index=True)
    type: Mapped[str] = mapped_column(String(20))  # note | call | whatsapp | email | stage_change | assignment | quote_sent | pdf_opened | created
    body: Mapped[str | None] = mapped_column(Text)
    meta: Mapped[dict | None] = mapped_column(JSONB)
    by_user_id: Mapped[int | None] = mapped_column(ForeignKey("app_user.id"))
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    by_user = relationship("User", lazy="joined")


class Quote(IdMixin, TimestampMixin, AuthorMixin, Base):
    __tablename__ = "quote"
    uuid: Mapped[uuid_lib.UUID] = mapped_column(UUID(as_uuid=True), default=uuid_lib.uuid4, unique=True)
    number: Mapped[str] = mapped_column(String(24), index=True)  # APX-2027-0001-Q
    lead_id: Mapped[int] = mapped_column(ForeignKey("lead.id", ondelete="CASCADE"), index=True)
    package_id: Mapped[int | None] = mapped_column(ForeignKey("package.id"))
    version: Mapped[int] = mapped_column(Integer, default=1)
    status: Mapped[str] = mapped_column(String(12), default="draft")  # draft | sent | accepted | expired
    selection: Mapped[dict] = mapped_column(JSONB)
    snapshot: Mapped[dict] = mapped_column(JSONB)
    price_breakdown: Mapped[dict] = mapped_column(JSONB)
    total_paise: Mapped[int] = mapped_column(BigInteger)
    valid_until: Mapped[date | None] = mapped_column(Date)
    pdf_url: Mapped[str | None] = mapped_column(String(800))
    share_token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    first_opened_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    open_count: Mapped[int] = mapped_column(Integer, default=0)
    notes: Mapped[str | None] = mapped_column(Text)
    cost_override_paise: Mapped[int | None] = mapped_column(BigInteger)  # R30 manual "your cost"; NULL = sum of selected supplier quotes


class Task(IdMixin, TimestampMixin, AuthorMixin, Base):
    """R31 reminder: 'share the Bali package with Mrs Sharma at 6 pm'."""

    __tablename__ = "task"
    title: Mapped[str] = mapped_column(String(200))
    notes: Mapped[str | None] = mapped_column(Text)
    due_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    lead_id: Mapped[int | None] = mapped_column(ForeignKey("lead.id", ondelete="CASCADE"), index=True)
    assigned_to: Mapped[int] = mapped_column(ForeignKey("app_user.id"), index=True)
    done_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), index=True)
    lead = relationship("Lead", lazy="joined")
    assignee = relationship("User", lazy="joined", foreign_keys=[assigned_to])
