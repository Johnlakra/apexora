from datetime import datetime
from pydantic import BaseModel, Field
from app.schemas.common import ORM, UrlStr


class SettingIn(BaseModel):
    value: dict


class SectionIn(BaseModel):
    id: int | None = None
    type: str
    label: str | None = None
    props: dict = {}
    sort_order: int = 0
    is_visible: bool = True


class SectionOut(SectionIn, ORM):
    id: int


class PageIn(BaseModel):
    slug: str = Field(pattern=r"^[a-z0-9-]+$")
    title: str
    seo_title: str | None = None
    seo_description: str | None = None
    is_published: bool = True


class PageOut(PageIn, ORM):
    id: int
    sections: list[SectionOut] = []


class SectionsReplace(BaseModel):
    sections: list[SectionIn]


class BannerIn(BaseModel):
    title: str
    subtitle: str | None = None
    image_url: UrlStr | None = None
    link: str | None = None
    placement: str = "top_bar"
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    is_active: bool = True


class BannerOut(BannerIn, ORM):
    id: int


class TestimonialIn(BaseModel):
    name: str
    city: str | None = None
    trip: str | None = None
    quote: str
    rating: int = Field(default=5, ge=1, le=5)
    image_url: UrlStr | None = None
    video_url: UrlStr | None = None
    photos: list[UrlStr] = Field(default_factory=list, max_length=30)
    package_id: int | None = None
    destination_id: int | None = None
    travel_month: str | None = Field(default=None, max_length=20)
    is_published: bool = True
    sort_order: int = 0


class TestimonialOut(TestimonialIn, ORM):
    id: int
    package_title: str | None = None
    package_slug: str | None = None
    destination_name: str | None = None


class PublicTestimonial(BaseModel):
    id: int
    name: str
    city: str | None
    trip: str | None
    quote: str
    rating: int
    image_url: str | None
    video_url: str | None
    photos: list[str]
    travel_month: str | None
    package_slug: str | None = None
    package_title: str | None = None
    destination_slug: str | None = None
    destination_name: str | None = None


class FaqIn(BaseModel):
    scope: str = Field(default="global", pattern="^(global|destination|package)$")
    ref_id: int | None = None
    question: str
    answer: str
    sort_order: int = 0
    is_published: bool = True


class FaqOut(FaqIn, ORM):
    id: int


class HomepageHealth(BaseModel):
    exists: bool
    is_published: bool
    page_id: int | None
    sections: dict[str, str]  # section type -> "visible" | "hidden" | "missing"


class TestimonialHealth(BaseModel):
    published: int
    with_photos: int


class StorageHealth(BaseModel):
    provider: str  # cloudinary | local
    persistent: bool


class RevalidationHealth(BaseModel):
    at: str | None = None
    ok: bool | None = None
    status: int | None = None
    error: str | None = None
    tags: list[str] = []


class HealthWarning(BaseModel):
    code: str
    message: str


class SiteHealth(BaseModel):
    homepage: HomepageHealth
    testimonials: TestimonialHealth
    storage: StorageHealth
    revalidation: RevalidationHealth
    warnings: list[HealthWarning]
