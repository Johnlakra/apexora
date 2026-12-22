"""Media library: store uploads through app/core/storage.py and keep a row per file."""
from fastapi import UploadFile
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core import storage
from app.models import Media

MAX_BATCH = 20
CHUNK = 1024 * 1024
LARGEST_ALLOWED = max(storage.IMAGE_MAX_BYTES, storage.LOCAL_FILE_MAX_BYTES, storage.CLOUDINARY_VIDEO_MAX_BYTES)


def media_out(m: Media) -> dict:
    return {
        "id": m.id, "url": m.url, "delivery_url": storage.delivery_url(m.url) if m.kind == "image" else m.url,
        "width": m.width, "height": m.height, "mime": m.mime, "kind": m.kind, "tag": m.tag, "alt": m.alt,
        "size_bytes": m.size_bytes, "provider": m.provider, "original_name": m.original_name, "created_at": m.created_at,
    }


async def read_limited(file: UploadFile) -> bytes:
    """Read in 1 MB chunks and stop as soon as the file is bigger than anything we accept. The exact per-type cap
    is applied by storage.validate() once the real type is known from the first bytes."""
    if file.size is not None and file.size > LARGEST_ALLOWED:
        raise storage.StorageError(f"File is larger than {LARGEST_ALLOWED // storage.MB} MB", 413)
    buf = bytearray()
    limit: int | None = None
    while chunk := await file.read(CHUNK):
        buf.extend(chunk)
        if limit is None and len(buf) >= 16:
            mime = storage.sniff_header(bytes(buf[:16]))  # header only; full check happens in validate()
            limit = storage.max_bytes(mime) if mime else LARGEST_ALLOWED
        if len(buf) > (limit or LARGEST_ALLOWED):
            raise storage.StorageError(f"File is larger than {(limit or LARGEST_ALLOWED) // storage.MB} MB", 413)
    return bytes(buf)


async def store_upload(db: Session, file: UploadFile, *, alt: str | None, tag: str | None, user_id: int) -> Media:
    """Raises storage.StorageError with a user-facing message."""
    storage.ensure_configured()
    data = await read_limited(file)
    mime = storage.validate(data)  # sniffed type; the browser's content_type is ignored
    kind = storage.media_kind(mime)
    obj = await storage.save(data, mime, kind)
    m = Media(url=obj.url, storage_key=obj.storage_key, provider=obj.provider, resource_type=obj.resource_type, mime=mime,
              width=obj.width, height=obj.height, size_bytes=obj.size_bytes, alt=alt, tag=tag, kind=kind,
              original_name=(file.filename or "")[:255] or None, created_by=user_id)
    db.add(m)
    db.flush()
    return m


def list_media(db: Session, *, kind: str | None, tag: str | None, q: str | None, page: int, page_size: int) -> dict:
    stmt = select(Media)
    if kind:
        stmt = stmt.where(Media.kind == kind)
    if tag:
        stmt = stmt.where(Media.tag == tag)
    if q:
        like = f"%{q}%"
        stmt = stmt.where(or_(Media.alt.ilike(like), Media.original_name.ilike(like), Media.tag.ilike(like),
                              Media.credit.ilike(like)))
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = db.scalars(stmt.order_by(Media.created_at.desc(), Media.id.desc()).offset((page - 1) * page_size).limit(page_size)).all()
    return {"items": [media_out(m) for m in rows], "total": total, "page": page, "page_size": page_size}


def tags_in_use(db: Session) -> list[str]:
    return [t for t in db.scalars(select(Media.tag).where(Media.tag.is_not(None)).distinct().order_by(Media.tag))]
