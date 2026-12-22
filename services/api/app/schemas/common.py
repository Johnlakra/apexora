from typing import Annotated, Generic, TypeVar

from pydantic import AfterValidator, BaseModel, ConfigDict

T = TypeVar("T")


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class Page(BaseModel, Generic[T]):
    items: list[T]
    total: int
    page: int
    page_size: int


class Message(BaseModel):
    detail: str


def check_url(v: str | None) -> str | None:
    """Only http(s) URLs or site-relative paths ("/img/x.webp"). Blocks javascript:, data:, protocol-relative //."""
    if v is None:
        return None
    v = v.strip()
    if not v:
        return None
    if len(v) > 800:
        raise ValueError("URL is too long (max 800 characters)")
    lower = v.lower()
    if lower.startswith(("https://", "http://")) or (v.startswith("/") and not v.startswith("//")):
        return v
    raise ValueError("Use a full https:// link or an uploaded file")


UrlStr = Annotated[str, AfterValidator(check_url)]
