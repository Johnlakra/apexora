from datetime import datetime
from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, SmallInteger, String, Text
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.db.base import AuthorMixin, Base, IdMixin, TimestampMixin

SECTION_TYPES = [
    "hero", "destination_rail", "signature_journeys", "assurance", "spotlight", "statement",
    "why_us", "testimonials", "founder_note", "cta", "rich_text", "faq", "stats", "offers", "traveller_moments",
]


class SiteSetting(TimestampMixin, AuthorMixin, Base):
    __tablename__ = "site_setting"
    key: Mapped[str] = mapped_column(String(60), primary_key=True)
    value: Mapped[dict] = mapped_column(JSONB)


class Page(IdMixin, TimestampMixin, AuthorMixin, Base):
    __tablename__ = "page"
    slug: Mapped[str] = mapped_column(String(120), unique=True)
    title: Mapped[str] = mapped_column(String(200))
    seo_title: Mapped[str | None] = mapped_column(String(200))
    seo_description: Mapped[str | None] = mapped_column(String(320))
    is_published: Mapped[bool] = mapped_column(Boolean, default=True)
    sections: Mapped[list["PageSection"]] = relationship(
        cascade="all, delete-orphan", order_by="PageSection.sort_order", lazy="selectin"
    )


class PageSection(IdMixin, TimestampMixin, AuthorMixin, Base):
    __tablename__ = "page_section"
    page_id: Mapped[int] = mapped_column(ForeignKey("page.id", ondelete="CASCADE"), index=True)
    type: Mapped[str] = mapped_column(String(40))
    label: Mapped[str | None] = mapped_column(String(120))
    props: Mapped[dict] = mapped_column(JSONB, default=dict)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    is_visible: Mapped[bool] = mapped_column(Boolean, default=True)


class Banner(IdMixin, TimestampMixin, AuthorMixin, Base):
    __tablename__ = "banner"
    title: Mapped[str] = mapped_column(String(200))
    subtitle: Mapped[str | None] = mapped_column(String(300))
    image_url: Mapped[str | None] = mapped_column(String(800))
    link: Mapped[str | None] = mapped_column(String(400))
    placement: Mapped[str] = mapped_column(String(30), default="top_bar")
    starts_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class Testimonial(IdMixin, TimestampMixin, AuthorMixin, Base):
    __tablename__ = "testimonial"
    name: Mapped[str] = mapped_column(String(120))
    city: Mapped[str | None] = mapped_column(String(80))
    trip: Mapped[str | None] = mapped_column(String(160))
    quote: Mapped[str] = mapped_column(Text)
    rating: Mapped[int] = mapped_column(SmallInteger, default=5)
    image_url: Mapped[str | None] = mapped_column(String(800))
    video_url: Mapped[str | None] = mapped_column(String(800))
    photos: Mapped[list[str]] = mapped_column(ARRAY(String(800)), default=list, server_default="{}")  # R28 trip photos
    package_id: Mapped[int | None] = mapped_column(ForeignKey("package.id", ondelete="SET NULL"), index=True)
    destination_id: Mapped[int | None] = mapped_column(ForeignKey("destination.id", ondelete="SET NULL"), index=True)
    travel_month: Mapped[str | None] = mapped_column(String(20))  # free text, e.g. "May 2026"
    is_published: Mapped[bool] = mapped_column(Boolean, default=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    package = relationship("Package", lazy="joined")
    destination = relationship("Destination", lazy="joined")


class Faq(IdMixin, TimestampMixin, AuthorMixin, Base):
    __tablename__ = "faq"
    scope: Mapped[str] = mapped_column(String(20), default="global")  # global | destination | package
    ref_id: Mapped[int | None] = mapped_column(Integer, index=True)
    question: Mapped[str] = mapped_column(String(300))
    answer: Mapped[str] = mapped_column(Text)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    is_published: Mapped[bool] = mapped_column(Boolean, default=True)
