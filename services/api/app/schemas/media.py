from datetime import datetime

from pydantic import BaseModel

from app.schemas.common import ORM


class MediaOut(ORM):
    id: int
    url: str
    delivery_url: str  # optimised (f_auto,q_auto) for Cloudinary images; same as url otherwise
    width: int | None
    height: int | None
    mime: str | None
    kind: str
    tag: str | None
    alt: str | None
    size_bytes: int | None
    provider: str
    original_name: str | None
    created_at: datetime | None = None


class MediaUploadError(BaseModel):
    filename: str | None
    detail: str
    status_code: int


class MediaBatchOut(BaseModel):
    items: list[MediaOut]
    errors: list[MediaUploadError]
