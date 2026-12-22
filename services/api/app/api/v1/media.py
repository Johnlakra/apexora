"""R24 media library: Cloudinary (or local disk in dev), multi-file upload, filters, delete."""
import logging

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy.orm import Session

from app.core import storage
from app.core.audit import audit, snapshot
from app.core.permissions import Principal, require
from app.db.session import get_db
from app.models import Media
from app.schemas.common import Page
from app.schemas.media import MediaBatchOut, MediaOut
from app.services.media import MAX_BATCH, list_media, media_out, store_upload, tags_in_use

router = APIRouter(prefix="/media", tags=["Media"])
log = logging.getLogger("apexora.media")

TAG_PATTERN = storage.KIND_RE


def _audit_upload(db: Session, p: Principal, m: Media) -> None:
    audit(db, actor_id=p.id, module="media", entity="media", entity_id=m.id, action="upload",
          after={"url": m.url, "tag": m.tag, "provider": m.provider}, ip=p.ip)


@router.post("", response_model=MediaOut, status_code=201)
async def upload(file: UploadFile = File(...), alt: str | None = Query(None, max_length=300),
                 tag: str | None = Query(None, pattern=TAG_PATTERN), db: Session = Depends(get_db),
                 p: Principal = Depends(require("media", "create"))):
    """Single file (multipart field `file`): JPG, PNG, WebP, AVIF (10 MB), PDF/MP4 (20 MB locally; PDF 10 MB on
    Cloudinary). The type is detected from the file's bytes. 503 when production has no Cloudinary keys."""
    try:
        m = await store_upload(db, file, alt=alt, tag=tag, user_id=p.id)
    except storage.StorageError as e:
        raise HTTPException(e.status_code, str(e)) from e
    _audit_upload(db, p, m)
    db.commit()
    return media_out(m)


@router.post("/batch", response_model=MediaBatchOut, status_code=201)
async def upload_many(files: list[UploadFile] = File(...), tag: str | None = Query(None, pattern=TAG_PATTERN),
                      db: Session = Depends(get_db), p: Principal = Depends(require("media", "create"))):
    """Several files at once (repeat the multipart field `files`). Each file succeeds or fails on its own:
    good files are saved and listed in `items`, rejected ones in `errors`."""
    if len(files) > MAX_BATCH:
        raise HTTPException(413, f"Upload at most {MAX_BATCH} files at a time")
    items, errors = [], []
    for f in files:
        try:
            m = await store_upload(db, f, alt=None, tag=tag, user_id=p.id)
        except storage.StorageError as e:
            errors.append({"filename": f.filename, "detail": str(e), "status_code": e.status_code})
            continue
        _audit_upload(db, p, m)
        db.commit()  # commit per file so a later failure never orphans an object already stored
        items.append(media_out(m))
    return {"items": items, "errors": errors}


@router.get("", response_model=Page[MediaOut])
def media_list(db: Session = Depends(get_db), _: Principal = Depends(require("media", "list")),
               kind: str | None = Query(None, pattern="^(image|pdf|video|file)$"), tag: str | None = None,
               q: str | None = None, page: int = Query(1, ge=1), page_size: int = Query(48, ge=1, le=200)):
    return list_media(db, kind=kind, tag=tag, q=q, page=page, page_size=page_size)


@router.get("/tags", response_model=list[str])
def media_tags(db: Session = Depends(get_db), _: Principal = Depends(require("media", "list"))):
    return tags_in_use(db)


@router.delete("/{media_id}", status_code=204)
async def delete_media(media_id: int, db: Session = Depends(get_db), p: Principal = Depends(require("media", "delete"))):
    """Removes the library row and the stored file (Cloudinary by public_id, or the local file).
    Pages that still use the URL will show a broken image, so the ERP should confirm first."""
    m = db.get(Media, media_id)
    if m is None:
        raise HTTPException(404, "File not found")
    before = snapshot(m)
    removed = await storage.delete(m.storage_key, provider=m.provider, kind=m.kind, resource_type=m.resource_type)
    if not removed:
        log.warning("media %s row deleted but stored object %s was not removed", m.id, m.storage_key)
    audit(db, actor_id=p.id, module="media", entity="media", entity_id=m.id, action="delete",
          before=before, after={"storage_removed": removed}, ip=p.ip)
    db.delete(m)
    db.commit()
