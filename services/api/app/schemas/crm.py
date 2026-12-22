from datetime import date, datetime
from uuid import UUID
from pydantic import BaseModel, EmailStr, Field, field_validator
from app.schemas.common import ORM


class SelectionIn(BaseModel):
    package_slug: str | None = None
    package_id: int | None = None
    hotel_class: int = Field(default=4, ge=1, le=5)
    adults: int = Field(default=2, ge=1, le=20)
    child_ages: list[int] = Field(default_factory=list, max_length=10)
    single_rooms: int = Field(default=0, ge=0, le=10)
    options: list[str] | None = None
    departure_id: int | None = None
    travel_date: date | None = None


class EnquiryIn(BaseModel):
    name: str = Field(min_length=2, max_length=150)
    phone: str = Field(min_length=6, max_length=20)
    email: EmailStr | None = None
    city: str | None = Field(default=None, max_length=120)
    travel_month: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}$")
    budget_band: str | None = Field(default=None, max_length=40)
    message: str | None = Field(default=None, max_length=2000)
    destination_slug: str | None = None
    selection: SelectionIn | None = None
    source: str = Field(default="website_form", pattern="^(website_form|package_pdf|callback)$")
    consent: bool = True
    utm_source: str | None = None
    utm_medium: str | None = None
    utm_campaign: str | None = None
    referrer_url: str | None = None
    landing_url: str | None = None
    website: str | None = None  # honeypot — must stay empty
    client_ref: str | None = Field(default=None, max_length=100)  # idempotency key fallback when the header can't be set

    @field_validator("name", "city", "message")
    @classmethod
    def strip(cls, v):
        return v.strip() if isinstance(v, str) else v


class EnquiryOut(BaseModel):
    lead_code: str
    quote_token: str | None = None
    whatsapp_url: str
    pdf_url: str | None = None


class CustomerIn(BaseModel):
    name: str = Field(min_length=2, max_length=150)
    phone: str | None = None
    email: EmailStr | None = None
    city: str | None = None
    notes: str | None = None


class CustomerOut(ORM):
    id: int
    name: str
    phone: str | None
    email: str | None
    city: str | None
    notes: str | None
    owner_id: int | None
    created_at: datetime


class UserBrief(ORM):
    id: int
    name: str
    email: str


class LeadOut(ORM):
    id: int
    code: str
    stage: str
    source: str
    customer: CustomerOut
    package_id: int | None
    package_title: str | None = None
    destination_id: int | None
    destination_name: str | None = None
    travel_month: str | None
    travel_date: date | None
    adults: int
    children: int
    child_ages: list[int]
    budget_band: str | None
    message: str | None
    lost_reason: str | None
    assigned_to: int | None
    assignee: UserBrief | None = None
    next_follow_up_at: datetime | None
    last_contacted_at: datetime | None
    utm_source: str | None
    utm_medium: str | None
    utm_campaign: str | None
    referrer_url: str | None
    customer_type: str = "b2c"
    created_at: datetime
    updated_at: datetime


class LeadCreate(BaseModel):
    customer_id: int | None = None
    customer: CustomerIn | None = None
    package_id: int | None = None
    destination_id: int | None = None
    source: str = "phone"
    travel_month: str | None = None
    travel_date: date | None = None
    adults: int = 2
    children: int = 0
    child_ages: list[int] = []
    budget_band: str | None = None
    message: str | None = None
    assigned_to: int | None = None
    next_follow_up_at: datetime | None = None
    customer_type: str = Field(default="b2c", pattern="^(b2c|b2b)$")


class LeadUpdate(BaseModel):
    package_id: int | None = None
    destination_id: int | None = None
    travel_month: str | None = None
    travel_date: date | None = None
    adults: int | None = None
    children: int | None = None
    child_ages: list[int] | None = None
    budget_band: str | None = None
    message: str | None = None
    next_follow_up_at: datetime | None = None
    customer_type: str | None = Field(default=None, pattern="^(b2c|b2b)$")


class StageIn(BaseModel):
    stage: str
    lost_reason: str | None = None
    note: str | None = None


class AssignIn(BaseModel):
    user_id: int | None


class ActivityIn(BaseModel):
    type: str = Field(pattern="^(note|call|whatsapp|email|meeting)$")
    body: str = Field(min_length=1, max_length=5000)
    next_follow_up_at: datetime | None = None


class ActivityOut(ORM):
    id: int
    type: str
    body: str | None
    meta: dict | None
    by_user: UserBrief | None = None
    at: datetime


class QuoteOut(ORM):
    id: int
    uuid: UUID
    number: str
    lead_id: int
    package_id: int | None
    version: int
    status: str
    selection: dict
    price_breakdown: dict
    total_paise: int
    valid_until: date | None
    pdf_url: str | None
    first_opened_at: datetime | None
    open_count: int
    notes: str | None
    created_at: datetime
    # R30 - present only when the caller has suppliers:view (omitted from the JSON otherwise)
    cost_paise: int | None = None
    margin_paise: int | None = None
    cost_source: str | None = None  # manual | suppliers
    selling_paise: int | None = None  # pre-tax selling price the margin is computed on


class QuoteCreate(BaseModel):
    selection: SelectionIn
    notes: str | None = None
    adjustment_paise: int = 0
    adjustment_label: str | None = None
    valid_days: int = Field(default=7, ge=1, le=90)


class QuoteCreated(QuoteOut):
    share_token: str
    share_url: str
