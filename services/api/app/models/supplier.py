"""R30 suppliers (DMCs, hotels, airlines...) and the rates they quote per lead."""
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import BigInteger, Boolean, Date, DateTime, ForeignKey, Numeric, SmallInteger, String, Text
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import AuthorMixin, Base, IdMixin, TimestampMixin

SUPPLIER_TYPES = ["dmc", "hotel", "airline", "transport", "visa", "activity", "other"]
SUPPLIER_QUOTE_STATUSES = ["requested", "received", "selected", "rejected"]


class Supplier(IdMixin, TimestampMixin, AuthorMixin, Base):
    __tablename__ = "supplier"
    name: Mapped[str] = mapped_column(String(200), index=True)
    type: Mapped[str] = mapped_column(String(20), default="dmc", index=True)
    destinations: Mapped[list[str]] = mapped_column(ARRAY(String(120)), default=list, server_default="{}")
    contact_name: Mapped[str | None] = mapped_column(String(150))
    phone: Mapped[str | None] = mapped_column(String(20))
    whatsapp: Mapped[str | None] = mapped_column(String(20))
    email: Mapped[str | None] = mapped_column(String(254))
    gstin: Mapped[str | None] = mapped_column(String(15))
    payment_terms: Mapped[str | None] = mapped_column(String(300))
    notes: Mapped[str | None] = mapped_column(Text)
    rating: Mapped[int | None] = mapped_column(SmallInteger)  # 1-5
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default="true")


class SupplierQuote(IdMixin, TimestampMixin, AuthorMixin, Base):
    __tablename__ = "supplier_quote"
    lead_id: Mapped[int] = mapped_column(ForeignKey("lead.id", ondelete="CASCADE"), index=True)
    supplier_id: Mapped[int] = mapped_column(ForeignKey("supplier.id"), index=True)
    service: Mapped[str] = mapped_column(String(120))  # "Land package", "Flights DEL-DPS", "Hotels Ubud"
    status: Mapped[str] = mapped_column(String(12), default="requested", index=True)
    currency: Mapped[str] = mapped_column(String(3), default="INR", server_default="INR")
    amount_minor: Mapped[int | None] = mapped_column(BigInteger)  # amount x 100 in `currency` (paise, cents...)
    fx_rate: Mapped[Decimal] = mapped_column(Numeric(14, 6), default=Decimal(1), server_default="1")  # INR per 1 unit
    cost_inr_paise: Mapped[int | None] = mapped_column(BigInteger)  # computed server-side
    valid_until: Mapped[date | None] = mapped_column(Date)
    notes: Mapped[str | None] = mapped_column(Text)
    attachment_url: Mapped[str | None] = mapped_column(String(800))
    requested_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    received_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    supplier: Mapped[Supplier] = relationship(lazy="joined")
