from datetime import date, datetime, timedelta, timezone
from uuid import UUID
from pydantic import BaseModel, Field, field_validator, model_validator
from app.schemas.common import ORM, UrlStr


class DestinationIn(BaseModel):
    region_key: str = Field(pattern="^(international|domestic)$")
    name: str = Field(min_length=2, max_length=120)
    slug: str | None = None
    country: str | None = None
    tagline: str | None = None
    summary: str | None = None
    hero_url: UrlStr | None = None
    card_url: UrlStr | None = None
    best_months: list[int] = []
    lat: float | None = None
    lng: float | None = None
    zoom: float = 5
    is_published: bool = False
    sort_order: int = 0
    seo_title: str | None = None
    seo_description: str | None = None


class DestinationOut(ORM):
    id: int
    name: str
    slug: str
    country: str | None
    tagline: str | None
    summary: str | None
    hero_url: str | None
    card_url: str | None
    best_months: list[int]
    lat: float | None
    lng: float | None
    zoom: float
    is_international: bool
    is_published: bool
    sort_order: int
    seo_title: str | None
    seo_description: str | None
    region_key: str | None = None


class StopIO(ORM):
    order: int
    city: str
    country: str | None = None
    lat: float
    lng: float
    nights: int = 0
    image_url: UrlStr | None = None
    note: str | None = None


class DayIO(ORM):
    day_number: int
    stop_order: int | None = None
    title: str
    description: str | None = None
    meal_b: bool = False
    meal_l: bool = False
    meal_d: bool = False
    meal_note: str | None = None
    image_url: UrlStr | None = None


class HotelIO(ORM):
    stop_order: int
    hotel_class: int = Field(ge=1, le=5)
    hotel_id: int | None = None
    name: str
    room_type: str | None = None
    board: str | None = None
    or_similar: bool = True


class InclusionIO(ORM):
    stop_order: int | None = None
    text: str
    sort_order: int = 0


class ExclusionIO(ORM):
    text: str
    sort_order: int = 0


class OptionIO(ORM):
    key: str = Field(pattern=r"^[a-z0-9][a-z0-9-]{0,59}$")
    activity_id: int | None = None
    day_number: int | None = None
    stop_order: int | None = None
    label: str
    description: str | None = None
    category: str = "sightseeing"
    price_adult_paise: int = 0
    price_child_paise: int | None = None
    default_selected: bool = False
    group_key: str | None = None
    adds_stop: dict | None = None
    sort_order: int = 0


class PriceIO(ORM):
    hotel_class: int = Field(ge=1, le=5)
    market_price_paise: int = Field(ge=0)
    selling_price_paise: int = Field(ge=0)
    child_with_bed_paise: int | None = None
    child_without_bed_paise: int | None = None
    infant_paise: int | None = None
    single_supplement_paise: int | None = None
    valid_from: date | None = None
    valid_to: date | None = None


class DepartureIO(ORM):
    id: int | None = None
    start_date: date
    seats_total: int | None = None
    seats_booked: int = 0
    price_delta_paise: int = 0
    status: str = "open"


IST = timezone(timedelta(hours=5, minutes=30))
BROCHURE_INCLUSIONS = ("flights", "hotels", "transfers", "sightseeing", "meals", "visa", "insurance", "tour_manager")


class DepartureIn(DepartureIO):
    """Departure as sent by the package editor. seats_booked is only used for NEW rows; for existing ids it is
    ignored (seats are managed in Fixed departures via PATCH /v1/departures/{id})."""
    seats_total: int | None = Field(default=None, ge=0, le=1000)
    seats_booked: int = Field(default=0, ge=0, le=1000)
    status: str = Field(default="open", pattern="^(open|few_left|sold_out|closed)$")

    @model_validator(mode="after")
    def _booked_within_total(self):
        if self.seats_total is not None and self.seats_booked > self.seats_total:
            raise ValueError("Seats booked cannot be more than total seats")
        return self


class PackageBase(BaseModel):
    destination_id: int
    title: str = Field(min_length=3, max_length=200)
    slug: str | None = None
    subtitle: str | None = None
    journey_intro: str | None = None
    nights: int = Field(ge=0, le=60)
    days: int = Field(ge=1, le=61)
    trip_type: str = Field(default="group", pattern="^(group|private|fit)$")
    themes: list[str] = []
    max_group_size: int | None = None
    vehicle: str | None = None
    flights_included: bool = False
    flights_note: str | None = None
    tour_manager: str | None = None
    tips_note: str | None = None
    meals_summary: str | None = None
    diet_options: list[str] = []
    visa_note: str | None = None
    joining_note: str | None = None
    highlights: list[str] = []
    food_highlights: list[str] = []
    what_to_expect: list[str] = []
    accent: str = Field(default="navy", pattern="^(navy|gold)$")
    policy_set_id: int | None = None
    is_featured: bool = False
    sort_order: int = 0
    hero_url: UrlStr | None = None
    card_url: UrlStr | None = None
    gallery: list[UrlStr] = []
    seo_title: str | None = None
    seo_description: str | None = None
    offer_label: str | None = Field(default=None, max_length=80)
    offer_starts_at: datetime | None = None
    offer_ends_at: datetime | None = None
    visibility: str = Field(default="public", pattern="^(public|private)$")
    brochure_mode: str = Field(default="generated", pattern="^(generated|uploaded)$")
    brochure_url: UrlStr | None = None
    brochure_tagline: str | None = Field(default=None, max_length=40)
    departure_cities: list[str] = Field(default_factory=list, max_length=20)
    brochure_inclusions: list[str] = Field(default_factory=list, max_length=len(BROCHURE_INCLUSIONS))

    @field_validator("offer_starts_at", "offer_ends_at")
    @classmethod
    def _offer_tz(cls, v: datetime | None) -> datetime | None:
        """Send ISO datetimes with an offset (e.g. 2027-02-14T23:59:59+05:30). Values without one are taken as
        India time, so 'ends 14 Feb' never ends 5h30 early."""
        if v is not None and v.tzinfo is None:
            return v.replace(tzinfo=IST)
        return v

    @field_validator("brochure_inclusions")
    @classmethod
    def _known_inclusions(cls, v: list[str]) -> list[str]:
        unknown = sorted(set(v) - set(BROCHURE_INCLUSIONS))
        if unknown:
            raise ValueError(f"Unknown brochure inclusions: {', '.join(unknown)}. Allowed: {', '.join(BROCHURE_INCLUSIONS)}")
        return list(dict.fromkeys(v))

    @field_validator("departure_cities")
    @classmethod
    def _clean_cities(cls, v: list[str]) -> list[str]:
        cleaned = [c.strip()[:80] for c in v if c and c.strip()]
        return list(dict.fromkeys(cleaned))


class PackageIn(PackageBase):
    stops: list[StopIO] = []
    itinerary: list[DayIO] = []
    hotels: list[HotelIO] = []
    inclusions: list[InclusionIO] = []
    exclusions: list[ExclusionIO] = []
    options: list[OptionIO] = []
    prices: list[PriceIO] = []
    departures: list[DepartureIn] = []


class PackageCard(ORM):
    id: int
    uuid: UUID
    title: str
    slug: str
    subtitle: str | None
    nights: int
    days: int
    trip_type: str
    themes: list[str]
    status: str
    is_featured: bool
    accent: str
    card_url: str | None
    hero_url: str | None
    destination_id: int
    destination_name: str | None = None
    destination_slug: str | None = None
    route: str = ""
    countries: int = 0
    starting_price_paise: int | None = None
    market_price_paise: int | None = None
    flights_included: bool = False
    updated_at: object | None = None
    visibility: str = "public"
    offer_label: str | None = None
    offer_starts_at: datetime | None = None
    offer_ends_at: datetime | None = None
    offer_active: bool = False
    brochure_mode: str = "generated"
    brochure_image: str | None = None
    brochure_tagline: str | None = None
    departure_cities: list[str] = []
    brochure_inclusions: list[str] = []


class PackageOut(PackageBase, ORM):
    id: int
    uuid: UUID
    slug: str
    status: str
    destination_name: str | None = None
    destination_slug: str | None = None
    is_international: bool = True
    route: str = ""
    stops: list[StopIO] = []
    itinerary: list[DayIO] = []
    hotels: list[HotelIO] = []
    inclusions: list[InclusionIO] = []
    exclusions: list[ExclusionIO] = []
    options: list[OptionIO] = []
    prices: list[PriceIO] = []
    departures: list[DepartureIO] = []
    policies: list[dict] = []
    offer_active: bool = False
    brochure_image: str | None = None


class DepartureRow(ORM):
    """One departure across packages (ERP Fixed departures screen)."""
    id: int
    package_id: int
    package_title: str
    package_slug: str
    package_status: str
    trip_type: str
    destination_name: str | None = None
    start_date: date
    end_date: date
    seats_total: int | None
    seats_booked: int
    seats_left: int | None
    price_delta_paise: int
    status: str
    from_price_paise: int | None = None


class DeparturePatch(BaseModel):
    start_date: date | None = None
    seats_total: int | None = Field(default=None, ge=0, le=1000)
    seats_booked: int | None = Field(default=None, ge=0, le=1000)
    price_delta_paise: int | None = None
    status: str | None = Field(default=None, pattern="^(open|few_left|sold_out|closed)$")


class PublicDeparture(BaseModel):
    """GET /public/departures item: a dated, bookable group tour."""
    id: int
    start_date: date
    end_date: date
    seats_total: int | None
    seats_left: int | None
    status: str
    price_delta_paise: int
    from_price_paise: int | None
    market_price_paise: int | None
    package: PackageCard


class CustomPackageIn(BaseModel):
    from_package_id: int | None = None


class CustomPackageOut(BaseModel):
    package_id: int
    slug: str
    title: str
    visibility: str


class HotelLibIn(BaseModel):
    name: str
    city: str
    country: str | None = None
    star_class: int = Field(default=4, ge=1, le=5)
    address: str | None = None
    image_url: UrlStr | None = None
    website: str | None = None


class HotelLibOut(HotelLibIn, ORM):
    id: int


class ActivityIn(BaseModel):
    name: str
    category: str = "sightseeing"
    city: str | None = None
    description: str | None = None
    default_price_paise: int = 0
    image_url: UrlStr | None = None


class ActivityOut(ActivityIn, ORM):
    id: int


class PolicyTemplateIn(BaseModel):
    kind: str = Field(pattern="^(payment|cancellation|hold|terms|what_to_expect|visa|contact|company_intro|exclusions|other)$")
    name: str
    title: str
    body: str | None = None
    rows: list[dict] | None = None
    bullets: list[str] | None = None


class PolicyTemplateOut(PolicyTemplateIn, ORM):
    id: int


class PolicySetIn(BaseModel):
    name: str
    description: str | None = None
    template_ids: list[int] = []


class PolicySetOut(ORM):
    id: int
    name: str
    description: str | None
    template_ids: list[int] = []


class PackageChoice(ORM):
    """Lightweight row for dropdowns and the launch checklist (GET /v1/packages/options)."""
    id: int
    title: str
    slug: str
    nights: int
    status: str
    visibility: str
    destination_id: int


class PreviewTokenOut(BaseModel):
    """GET /v1/packages/{id}/preview-token: short-lived link token for GET /public/packages/preview/{token}."""
    token: str
    expires_at: datetime
    slug: str
