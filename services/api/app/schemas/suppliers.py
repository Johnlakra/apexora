from datetime import date, datetime

from pydantic import BaseModel, EmailStr, Field, field_validator

from app.schemas.common import ORM, UrlStr

SUPPLIER_TYPE_RE = "^(dmc|hotel|airline|transport|visa|activity|other)$"
SQ_STATUS_RE = "^(requested|received|selected|rejected)$"


class SupplierIn(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    type: str = Field(default="dmc", pattern=SUPPLIER_TYPE_RE)
    destinations: list[str] = Field(default_factory=list, max_length=50)
    contact_name: str | None = Field(default=None, max_length=150)
    phone: str | None = Field(default=None, max_length=20)
    whatsapp: str | None = Field(default=None, max_length=20)
    email: EmailStr | None = None
    gstin: str | None = Field(default=None, pattern=r"^[0-9A-Z]{15}$")
    payment_terms: str | None = Field(default=None, max_length=300)
    notes: str | None = Field(default=None, max_length=5000)
    rating: int | None = Field(default=None, ge=1, le=5)
    is_active: bool = True

    @field_validator("gstin", mode="before")
    @classmethod
    def _upper(cls, v):
        return v.strip().upper() or None if isinstance(v, str) else v

    @field_validator("destinations")
    @classmethod
    def _clean(cls, v: list[str]) -> list[str]:
        return list(dict.fromkeys(x.strip()[:120] for x in v if x and x.strip()))


class SupplierOut(SupplierIn, ORM):
    id: int
    email: str | None = None
    created_at: datetime


class SupplierQuoteIn(BaseModel):
    supplier_id: int
    service: str = Field(min_length=1, max_length=120)
    status: str = Field(default="requested", pattern=SQ_STATUS_RE)
    currency: str = Field(default="INR", pattern="^[A-Z]{3}$")
    amount_minor: int | None = Field(default=None, ge=0, description="Amount x 100 in `currency` (e.g. USD 1,250.50 -> 125050)")
    fx_rate: float = Field(default=1.0, gt=0, le=100000, description="INR for 1 unit of `currency`; ignored for INR")
    valid_until: date | None = None
    notes: str | None = Field(default=None, max_length=5000)
    attachment_url: UrlStr | None = None
    requested_at: datetime | None = None
    received_at: datetime | None = None


class SupplierQuotePatch(BaseModel):
    supplier_id: int | None = None
    service: str | None = Field(default=None, min_length=1, max_length=120)
    status: str | None = Field(default=None, pattern=SQ_STATUS_RE)
    currency: str | None = Field(default=None, pattern="^[A-Z]{3}$")
    amount_minor: int | None = Field(default=None, ge=0)
    fx_rate: float | None = Field(default=None, gt=0, le=100000)
    valid_until: date | None = None
    notes: str | None = Field(default=None, max_length=5000)
    attachment_url: UrlStr | None = None
    requested_at: datetime | None = None
    received_at: datetime | None = None


class SupplierBrief(ORM):
    id: int
    name: str
    type: str
    phone: str | None
    whatsapp: str | None
    email: str | None


class SupplierQuoteOut(ORM):
    id: int
    lead_id: int
    supplier_id: int
    supplier: SupplierBrief
    service: str
    status: str
    currency: str
    amount_minor: int | None
    fx_rate: float
    cost_inr_paise: int | None
    valid_until: date | None
    notes: str | None
    attachment_url: str | None
    requested_at: datetime | None
    received_at: datetime | None
    created_at: datetime


class QuoteCostIn(BaseModel):
    cost_paise: int | None = Field(default=None, ge=0, description="Manual 'your cost' override; null = sum of selected supplier quotes")
