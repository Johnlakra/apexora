from datetime import datetime
from pydantic import BaseModel, Field
from app.schemas.common import ORM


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
    image_url: str | None = None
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
    image_url: str | None = None
    video_url: str | None = None
    is_published: bool = True
    sort_order: int = 0


class TestimonialOut(TestimonialIn, ORM):
    id: int


class FaqIn(BaseModel):
    scope: str = Field(default="global", pattern="^(global|destination|package)$")
    ref_id: int | None = None
    question: str
    answer: str
    sort_order: int = 0
    is_published: bool = True


class FaqOut(FaqIn, ORM):
    id: int
