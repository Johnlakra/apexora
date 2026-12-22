import uuid as uuid_lib
from datetime import date, datetime
from sqlalchemy import BigInteger, Boolean, Date, DateTime, Float, ForeignKey, Integer, SmallInteger, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.db.base import AuthorMixin, Base, IdMixin, TimestampMixin


class Media(IdMixin, TimestampMixin, AuthorMixin, Base):
    __tablename__ = "media"
    url: Mapped[str] = mapped_column(String(800))
    storage_key: Mapped[str | None] = mapped_column(String(500))
    mime: Mapped[str | None] = mapped_column(String(100))
    width: Mapped[int | None] = mapped_column(Integer)
    height: Mapped[int | None] = mapped_column(Integer)
    size_bytes: Mapped[int | None] = mapped_column(BigInteger)
    alt: Mapped[str | None] = mapped_column(String(300))
    credit: Mapped[str | None] = mapped_column(String(200))
    kind: Mapped[str] = mapped_column(String(20), default="image")  # image | pdf | video | file
    tag: Mapped[str | None] = mapped_column(String(40), index=True)  # testimonial | package | trip-photo | ...
    provider: Mapped[str] = mapped_column(String(20), default="local", server_default="local")  # local | cloudinary
    original_name: Mapped[str | None] = mapped_column(String(255))
    resource_type: Mapped[str | None] = mapped_column(String(10))  # Cloudinary resource_type (image | video | raw)


class Region(IdMixin, Base):
    __tablename__ = "region"
    key: Mapped[str] = mapped_column(String(30), unique=True)  # international | domestic
    name: Mapped[str] = mapped_column(String(60))
    sort_order: Mapped[int] = mapped_column(Integer, default=0)


class Destination(IdMixin, TimestampMixin, AuthorMixin, Base):
    __tablename__ = "destination"
    region_id: Mapped[int] = mapped_column(ForeignKey("region.id"))
    name: Mapped[str] = mapped_column(String(120))
    slug: Mapped[str] = mapped_column(String(140), unique=True)
    country: Mapped[str | None] = mapped_column(String(80))
    tagline: Mapped[str | None] = mapped_column(String(200))
    summary: Mapped[str | None] = mapped_column(Text)
    hero_url: Mapped[str | None] = mapped_column(String(800))
    card_url: Mapped[str | None] = mapped_column(String(800))
    best_months: Mapped[list[int]] = mapped_column(ARRAY(SmallInteger), default=list)
    lat: Mapped[float | None] = mapped_column(Float)
    lng: Mapped[float | None] = mapped_column(Float)
    zoom: Mapped[float] = mapped_column(Float, default=5)
    is_international: Mapped[bool] = mapped_column(Boolean, default=True)
    is_published: Mapped[bool] = mapped_column(Boolean, default=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    seo_title: Mapped[str | None] = mapped_column(String(200))
    seo_description: Mapped[str | None] = mapped_column(String(320))
    region: Mapped[Region] = relationship(lazy="joined")


class Hotel(IdMixin, TimestampMixin, AuthorMixin, Base):
    __tablename__ = "hotel"
    name: Mapped[str] = mapped_column(String(200))
    city: Mapped[str] = mapped_column(String(120))
    country: Mapped[str | None] = mapped_column(String(80))
    star_class: Mapped[int] = mapped_column(SmallInteger, default=4)
    address: Mapped[str | None] = mapped_column(String(400))
    image_url: Mapped[str | None] = mapped_column(String(800))
    website: Mapped[str | None] = mapped_column(String(400))


class Activity(IdMixin, TimestampMixin, AuthorMixin, Base):
    __tablename__ = "activity"
    name: Mapped[str] = mapped_column(String(200))
    category: Mapped[str] = mapped_column(String(30), default="sightseeing")
    city: Mapped[str | None] = mapped_column(String(120))
    description: Mapped[str | None] = mapped_column(Text)
    default_price_paise: Mapped[int] = mapped_column(BigInteger, default=0)
    image_url: Mapped[str | None] = mapped_column(String(800))


class PolicyTemplate(IdMixin, TimestampMixin, AuthorMixin, Base):
    """Fixed parts of the itinerary PDF and website: payment, cancellation, hold, terms, etc."""

    __tablename__ = "policy_template"
    kind: Mapped[str] = mapped_column(String(30), index=True)
    name: Mapped[str] = mapped_column(String(150))
    title: Mapped[str] = mapped_column(String(150))
    body: Mapped[str | None] = mapped_column(Text)  # rich text (HTML)
    rows: Mapped[list | None] = mapped_column(JSONB)  # structured tables: [{"label":..,"value":..}]
    bullets: Mapped[list | None] = mapped_column(JSONB)  # list of strings


class PolicySet(IdMixin, TimestampMixin, AuthorMixin, Base):
    __tablename__ = "policy_set"
    name: Mapped[str] = mapped_column(String(150), unique=True)
    description: Mapped[str | None] = mapped_column(String(300))
    items: Mapped[list["PolicySetItem"]] = relationship(
        cascade="all, delete-orphan", order_by="PolicySetItem.sort_order", lazy="selectin"
    )


class PolicySetItem(IdMixin, Base):
    __tablename__ = "policy_set_item"
    policy_set_id: Mapped[int] = mapped_column(ForeignKey("policy_set.id", ondelete="CASCADE"))
    policy_template_id: Mapped[int] = mapped_column(ForeignKey("policy_template.id", ondelete="CASCADE"))
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    template: Mapped[PolicyTemplate] = relationship(lazy="joined")


class Package(IdMixin, TimestampMixin, AuthorMixin, Base):
    __tablename__ = "package"
    uuid: Mapped[uuid_lib.UUID] = mapped_column(UUID(as_uuid=True), default=uuid_lib.uuid4, unique=True)
    destination_id: Mapped[int] = mapped_column(ForeignKey("destination.id"), index=True)
    title: Mapped[str] = mapped_column(String(200))
    slug: Mapped[str] = mapped_column(String(220), unique=True)
    subtitle: Mapped[str | None] = mapped_column(String(300))
    journey_intro: Mapped[str | None] = mapped_column(Text)
    nights: Mapped[int] = mapped_column(SmallInteger)
    days: Mapped[int] = mapped_column(SmallInteger)
    trip_type: Mapped[str] = mapped_column(String(20), default="group")  # group | private | fit
    themes: Mapped[list[str]] = mapped_column(ARRAY(String(30)), default=list)  # honeymoon, family, pilgrimage...
    max_group_size: Mapped[int | None] = mapped_column(SmallInteger)
    vehicle: Mapped[str | None] = mapped_column(String(120))
    flights_included: Mapped[bool] = mapped_column(Boolean, default=False)
    flights_note: Mapped[str | None] = mapped_column(String(200))
    tour_manager: Mapped[str | None] = mapped_column(String(200))
    tips_note: Mapped[str | None] = mapped_column(String(200))
    meals_summary: Mapped[str | None] = mapped_column(String(300))
    diet_options: Mapped[list[str]] = mapped_column(ARRAY(String(20)), default=list)
    visa_note: Mapped[str | None] = mapped_column(String(300))
    joining_note: Mapped[str | None] = mapped_column(Text)
    highlights: Mapped[list[str]] = mapped_column(ARRAY(Text), default=list)
    food_highlights: Mapped[list[str]] = mapped_column(ARRAY(Text), default=list)
    what_to_expect: Mapped[list[str]] = mapped_column(ARRAY(Text), default=list)
    accent: Mapped[str] = mapped_column(String(10), default="navy")  # navy | gold
    policy_set_id: Mapped[int | None] = mapped_column(ForeignKey("policy_set.id"))
    status: Mapped[str] = mapped_column(String(12), default="draft", index=True)
    is_featured: Mapped[bool] = mapped_column(Boolean, default=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    hero_url: Mapped[str | None] = mapped_column(String(800))
    card_url: Mapped[str | None] = mapped_column(String(800))
    gallery: Mapped[list[str]] = mapped_column(ARRAY(String(800)), default=list)
    seo_title: Mapped[str | None] = mapped_column(String(200))
    seo_description: Mapped[str | None] = mapped_column(String(320))
    # R26 seasonal offers: active while now is inside [offer_starts_at, offer_ends_at] (open-ended when NULL)
    offer_label: Mapped[str | None] = mapped_column(String(80))
    offer_starts_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    offer_ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # R32: private = custom trip for one lead; never listed on the website, still usable in quotes by token
    visibility: Mapped[str] = mapped_column(String(10), default="public", server_default="public", index=True)
    # R29 one-page brochure (docs/brochure-spec.md)
    brochure_mode: Mapped[str] = mapped_column(String(10), default="generated", server_default="generated")  # generated | uploaded
    brochure_url: Mapped[str | None] = mapped_column(String(800))
    brochure_tagline: Mapped[str | None] = mapped_column(String(40))
    departure_cities: Mapped[list[str]] = mapped_column(ARRAY(String(80)), default=list, server_default="{}")
    brochure_inclusions: Mapped[list[str]] = mapped_column(ARRAY(String(20)), default=list, server_default="{}")

    destination: Mapped[Destination] = relationship(lazy="joined")
    policy_set: Mapped[PolicySet | None] = relationship(lazy="selectin")
    stops: Mapped[list["PackageStop"]] = relationship(cascade="all, delete-orphan", order_by="PackageStop.order", lazy="selectin")
    itinerary: Mapped[list["PackageDay"]] = relationship(cascade="all, delete-orphan", order_by="PackageDay.day_number", lazy="selectin")
    hotels: Mapped[list["PackageHotel"]] = relationship(cascade="all, delete-orphan", lazy="selectin")
    inclusions: Mapped[list["PackageInclusion"]] = relationship(cascade="all, delete-orphan", order_by="PackageInclusion.sort_order", lazy="selectin")
    exclusions: Mapped[list["PackageExclusion"]] = relationship(cascade="all, delete-orphan", order_by="PackageExclusion.sort_order", lazy="selectin")
    options: Mapped[list["PackageOption"]] = relationship(cascade="all, delete-orphan", order_by="PackageOption.sort_order", lazy="selectin")
    prices: Mapped[list["PackagePrice"]] = relationship(cascade="all, delete-orphan", order_by="PackagePrice.hotel_class", lazy="selectin")
    departures: Mapped[list["Departure"]] = relationship(cascade="all, delete-orphan", order_by="Departure.start_date", lazy="selectin")


class PackageStop(IdMixin, Base):
    __tablename__ = "package_stop"
    package_id: Mapped[int] = mapped_column(ForeignKey("package.id", ondelete="CASCADE"), index=True)
    order: Mapped[int] = mapped_column(SmallInteger)
    city: Mapped[str] = mapped_column(String(120))
    country: Mapped[str | None] = mapped_column(String(80))
    lat: Mapped[float] = mapped_column(Float)
    lng: Mapped[float] = mapped_column(Float)
    nights: Mapped[int] = mapped_column(SmallInteger, default=0)
    image_url: Mapped[str | None] = mapped_column(String(800))
    note: Mapped[str | None] = mapped_column(String(300))


class PackageDay(IdMixin, Base):
    __tablename__ = "package_day"
    package_id: Mapped[int] = mapped_column(ForeignKey("package.id", ondelete="CASCADE"), index=True)
    day_number: Mapped[int] = mapped_column(SmallInteger)
    stop_order: Mapped[int | None] = mapped_column(SmallInteger)  # links to PackageStop.order
    title: Mapped[str] = mapped_column(String(250))
    description: Mapped[str | None] = mapped_column(Text)
    meal_b: Mapped[bool] = mapped_column(Boolean, default=False)
    meal_l: Mapped[bool] = mapped_column(Boolean, default=False)
    meal_d: Mapped[bool] = mapped_column(Boolean, default=False)
    meal_note: Mapped[str | None] = mapped_column(String(120))
    image_url: Mapped[str | None] = mapped_column(String(800))


class PackageHotel(IdMixin, Base):
    __tablename__ = "package_hotel"
    package_id: Mapped[int] = mapped_column(ForeignKey("package.id", ondelete="CASCADE"), index=True)
    stop_order: Mapped[int] = mapped_column(SmallInteger)
    hotel_class: Mapped[int] = mapped_column(SmallInteger)  # 3 | 4 | 5
    hotel_id: Mapped[int | None] = mapped_column(ForeignKey("hotel.id"))
    name: Mapped[str] = mapped_column(String(200))  # denormalised so packages survive library edits
    room_type: Mapped[str | None] = mapped_column(String(120))
    board: Mapped[str | None] = mapped_column(String(80))
    or_similar: Mapped[bool] = mapped_column(Boolean, default=True)


class PackageInclusion(IdMixin, Base):
    __tablename__ = "package_inclusion"
    package_id: Mapped[int] = mapped_column(ForeignKey("package.id", ondelete="CASCADE"), index=True)
    stop_order: Mapped[int | None] = mapped_column(SmallInteger)  # NULL = whole trip
    text: Mapped[str] = mapped_column(Text)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)


class PackageExclusion(IdMixin, Base):
    __tablename__ = "package_exclusion"
    package_id: Mapped[int] = mapped_column(ForeignKey("package.id", ondelete="CASCADE"), index=True)
    text: Mapped[str] = mapped_column(Text)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)


class PackageOption(IdMixin, Base):
    """Optional activity / upgrade. Default-selected options are already in the base price."""

    __tablename__ = "package_option"
    package_id: Mapped[int] = mapped_column(ForeignKey("package.id", ondelete="CASCADE"), index=True)
    key: Mapped[str] = mapped_column(String(60))  # stable id used in selections, e.g. "jungfraujoch"
    activity_id: Mapped[int | None] = mapped_column(ForeignKey("activity.id"))
    day_number: Mapped[int | None] = mapped_column(SmallInteger)
    stop_order: Mapped[int | None] = mapped_column(SmallInteger)
    label: Mapped[str] = mapped_column(String(200))
    description: Mapped[str | None] = mapped_column(Text)
    category: Mapped[str] = mapped_column(String(30), default="sightseeing")
    price_adult_paise: Mapped[int] = mapped_column(BigInteger, default=0)
    price_child_paise: Mapped[int | None] = mapped_column(BigInteger)
    default_selected: Mapped[bool] = mapped_column(Boolean, default=False)
    group_key: Mapped[str | None] = mapped_column(String(60))  # either/or group, e.g. "paris-day6"
    adds_stop: Mapped[dict | None] = mapped_column(JSONB)  # optional extra map stop {city,lat,lng,nights}
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    __table_args__ = (UniqueConstraint("package_id", "key"),)


class PackagePrice(IdMixin, Base):
    __tablename__ = "package_price"
    package_id: Mapped[int] = mapped_column(ForeignKey("package.id", ondelete="CASCADE"), index=True)
    hotel_class: Mapped[int] = mapped_column(SmallInteger)
    market_price_paise: Mapped[int] = mapped_column(BigInteger)
    selling_price_paise: Mapped[int] = mapped_column(BigInteger)  # per adult, twin sharing
    child_with_bed_paise: Mapped[int | None] = mapped_column(BigInteger)
    child_without_bed_paise: Mapped[int | None] = mapped_column(BigInteger)
    infant_paise: Mapped[int | None] = mapped_column(BigInteger)
    single_supplement_paise: Mapped[int | None] = mapped_column(BigInteger)
    valid_from: Mapped[date | None] = mapped_column(Date)
    valid_to: Mapped[date | None] = mapped_column(Date)
    __table_args__ = (UniqueConstraint("package_id", "hotel_class"),)


class Departure(IdMixin, Base):
    __tablename__ = "departure"
    package_id: Mapped[int] = mapped_column(ForeignKey("package.id", ondelete="CASCADE"), index=True)
    start_date: Mapped[date] = mapped_column(Date)
    seats_total: Mapped[int | None] = mapped_column(SmallInteger)
    seats_booked: Mapped[int] = mapped_column(SmallInteger, default=0)
    price_delta_paise: Mapped[int] = mapped_column(BigInteger, default=0)  # per person; airline-style ladder
    status: Mapped[str] = mapped_column(String(12), default="open")  # open | few_left | sold_out | closed
