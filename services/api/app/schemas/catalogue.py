from datetime import date
from uuid import UUID
from pydantic import BaseModel, Field
from app.schemas.common import ORM


class DestinationIn(BaseModel):
    region_key: str = Field(pattern="^(international|domestic)$")
    name: str = Field(min_length=2, max_length=120)
    slug: str | None = None
    country: str | None = None
    tagline: str | None = None
    summary: str | None = None
    hero_url: str | None = None
    card_url: str | None = None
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
    image_url: str | None = None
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
    image_url: str | None = None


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
    hero_url: str | None = None
    card_url: str | None = None
    gallery: list[str] = []
    seo_title: str | None = None
    seo_description: str | None = None


class PackageIn(PackageBase):
    stops: list[StopIO] = []
    itinerary: list[DayIO] = []
    hotels: list[HotelIO] = []
    inclusions: list[InclusionIO] = []
    exclusions: list[ExclusionIO] = []
    options: list[OptionIO] = []
    prices: list[PriceIO] = []
    departures: list[DepartureIO] = []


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


class HotelLibIn(BaseModel):
    name: str
    city: str
    country: str | None = None
    star_class: int = Field(default=4, ge=1, le=5)
    address: str | None = None
    image_url: str | None = None
    website: str | None = None


class HotelLibOut(HotelLibIn, ORM):
    id: int


class ActivityIn(BaseModel):
    name: str
    category: str = "sightseeing"
    city: str | None = None
    description: str | None = None
    default_price_paise: int = 0
    image_url: str | None = None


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
