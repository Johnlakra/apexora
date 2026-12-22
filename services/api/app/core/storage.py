"""Storage adapter for uploaded media (R24).

Cloudinary when CLOUDINARY_CLOUD_NAME / API_KEY / API_SECRET are all set (same SDK pattern as cyd_Id_BE
utils/cloudinaryConfig.js + fileUpload.js), local disk under MEDIA_ROOT otherwise. Unlike CYD we keep the
Cloudinary `public_id` as `storage_key` and delete by it, instead of rebuilding a path from a hard-coded folder.

Render free instances wipe the local disk on every restart, so production must use Cloudinary.
"""
from __future__ import annotations

import io
import logging
import uuid
from dataclasses import dataclass
from pathlib import Path

from starlette.concurrency import run_in_threadpool

from app.core.config import settings

log = logging.getLogger("apexora.storage")

MB = 1024 * 1024
IMAGE_MAX_BYTES = 10 * MB  # Cloudinary free plan image limit; applied locally too so dev matches prod
CLOUDINARY_FILE_MAX_BYTES = 10 * MB  # PDFs are stored as Cloudinary "image" resources -> same 10 MB cap
CLOUDINARY_VIDEO_MAX_BYTES = 20 * MB
LOCAL_FILE_MAX_BYTES = 20 * MB

# SVG is deliberately not allowed: it can carry scripts. The real type is sniffed from the bytes (sniff_mime);
# the browser-sent content_type is never trusted.
ALLOWED_MIME = {
    "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/avif": ".avif",
    "application/pdf": ".pdf", "video/mp4": ".mp4",
}
PILLOW_FORMATS = {"JPEG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp"}
MP4_BRANDS = (b"isom", b"iso2", b"iso4", b"iso5", b"iso6", b"mp41", b"mp42", b"avc1", b"M4V ", b"dash", b"MSNV", b"3gp4", b"3gp5")
KIND_RE = r"^[a-z0-9][a-z0-9_-]{0,39}$"
OPTIMIZE = "f_auto,q_auto"


class StorageError(Exception):
    """Raised with a user-facing message when a file cannot be stored."""

    def __init__(self, message: str, status_code: int = 400):
        super().__init__(message)
        self.status_code = status_code


@dataclass(frozen=True)
class StoredObject:
    url: str
    storage_key: str
    provider: str  # cloudinary | local
    width: int | None = None
    height: int | None = None
    size_bytes: int = 0
    resource_type: str | None = None  # Cloudinary resource_type returned by the upload (image | video | raw)


def provider_name() -> str:
    return "cloudinary" if settings.cloudinary_enabled else "local"


def media_kind(mime: str) -> str:
    if mime.startswith("image/"):
        return "image"
    if mime == "application/pdf":
        return "pdf"
    if mime.startswith("video/"):
        return "video"
    return "file"


def max_bytes(mime: str) -> int:
    kind = media_kind(mime)
    if kind == "image":
        return IMAGE_MAX_BYTES
    if settings.cloudinary_enabled:
        return CLOUDINARY_VIDEO_MAX_BYTES if kind == "video" else CLOUDINARY_FILE_MAX_BYTES
    return LOCAL_FILE_MAX_BYTES


UNSUPPORTED = "Upload a JPG, PNG, WebP, AVIF, PDF or MP4 file"


def sniff_header(data: bytes) -> str | None:
    head = data[:16]
    if head.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if head.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "image/webp"
    if head.startswith(b"%PDF-"):
        return "application/pdf"
    if head[4:8] == b"ftyp":
        brand = head[8:12]
        if brand in (b"avif", b"avis"):
            return "image/avif"
        if brand in MP4_BRANDS:
            return "video/mp4"
    return None


def sniff_mime(data: bytes) -> str | None:
    """The file's real type from its magic bytes; JPEG/PNG/WebP must also decode with Pillow."""
    mime = sniff_header(data)
    if mime in PILLOW_FORMATS.values():
        try:
            from PIL import Image

            with Image.open(io.BytesIO(data)) as im:
                im.verify()
                if PILLOW_FORMATS.get(im.format or "") != mime:
                    return None
        except Exception:  # noqa: BLE001 - corrupt or disguised file
            return None
    return mime


def validate(data: bytes, declared_mime: str | None = None) -> str:
    """Return the sniffed MIME type or raise StorageError. `declared_mime` is ignored on purpose."""
    if not data:
        raise StorageError("The file is empty", 400)
    mime = sniff_mime(data)
    if mime is None or mime not in ALLOWED_MIME:
        raise StorageError(UNSUPPORTED, 415)
    limit = max_bytes(mime)
    if len(data) > limit:
        raise StorageError(f"File is larger than {limit // MB} MB", 413)
    return mime


def delivery_url(url: str | None, transform: str = OPTIMIZE) -> str | None:
    """Optimised delivery URL: inserts `f_auto,q_auto` after `/upload/` for Cloudinary image URLs.
    Non-Cloudinary URLs and already-transformed URLs are returned unchanged."""
    if not url or "res.cloudinary.com" not in url or "/image/upload/" not in url:
        return url
    head, tail = url.split("/image/upload/", 1)
    if tail.startswith(transform + "/") or tail.split("/", 1)[0].startswith(("f_", "q_", "w_", "c_")):
        return url
    return f"{head}/image/upload/{transform}/{tail}"


# ---------------- cloudinary ----------------
_configured = False


def _cloudinary():
    global _configured
    import cloudinary
    import cloudinary.uploader

    if not _configured:
        cloudinary.config(cloud_name=settings.CLOUDINARY_CLOUD_NAME, api_key=settings.CLOUDINARY_API_KEY,
                          api_secret=settings.CLOUDINARY_API_SECRET, secure=True)
        _configured = True
    return cloudinary.uploader


def _cloudinary_folder(kind: str) -> str:
    return f"{settings.CLOUDINARY_FOLDER.strip('/') or 'apexora'}/{kind}"


def _cloudinary_upload(data: bytes, kind: str) -> StoredObject:
    uploader = _cloudinary()
    try:
        res = uploader.upload(io.BytesIO(data), folder=_cloudinary_folder(kind), resource_type="auto",
                              unique_filename=True, overwrite=False)
    except Exception as e:  # noqa: BLE001 - SDK raises its own Error types
        log.warning("cloudinary upload failed: %s", e)
        raise StorageError("Could not upload to the image service. Please try again.", 502) from e
    return StoredObject(url=res["secure_url"], storage_key=res["public_id"], provider="cloudinary",
                        width=res.get("width"), height=res.get("height"), size_bytes=int(res.get("bytes") or len(data)),
                        resource_type=res.get("resource_type"))


def _cloudinary_delete(public_id: str, resource_type: str) -> bool:
    uploader = _cloudinary()
    try:
        res = uploader.destroy(public_id, resource_type=resource_type, invalidate=True)
    except Exception as e:  # noqa: BLE001
        log.warning("cloudinary delete %s failed: %s", public_id, e)
        return False
    return res.get("result") in ("ok", "not found")


# ---------------- local disk ----------------
def _local_root() -> Path:
    return Path(settings.MEDIA_ROOT).resolve()


def _image_size(data: bytes) -> tuple[int | None, int | None]:
    try:
        from PIL import Image

        with Image.open(io.BytesIO(data)) as im:
            return im.size
    except Exception:  # noqa: BLE001 - dimensions are optional metadata
        return None, None


def _local_save(data: bytes, mime: str, kind: str) -> StoredObject:
    key = f"uploads/{kind}/{uuid.uuid4().hex}{ALLOWED_MIME[mime]}"
    path = _local_root() / key
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    width, height = _image_size(data) if mime.startswith("image/") else (None, None)
    return StoredObject(url=f"{settings.API_PUBLIC_URL}{settings.MEDIA_URL}/{key}", storage_key=key, provider="local",
                        width=width, height=height, size_bytes=len(data))


def _local_delete(key: str) -> bool:
    root = _local_root()
    path = (root / key).resolve()
    if root not in path.parents:  # never delete outside MEDIA_ROOT
        log.warning("refusing to delete %s outside media root", key)
        return False
    try:
        path.unlink(missing_ok=True)
        return True
    except OSError as e:
        log.warning("local delete %s failed: %s", key, e)
        return False


# ---------------- public API ----------------
def ensure_configured() -> None:
    """Production must not write to Render's ephemeral disk: refuse instead of silently losing files later."""
    if settings.is_prod and not settings.cloudinary_enabled:
        raise StorageError("Image storage not configured. Ask the developer to add the Cloudinary keys.", 503)


async def save(data: bytes, mime: str, kind: str) -> StoredObject:
    """Store bytes whose type was already sniffed by validate(); `kind` is the folder (image/pdf/video)."""
    ensure_configured()
    if mime not in ALLOWED_MIME:
        raise StorageError(UNSUPPORTED, 415)
    if settings.cloudinary_enabled:
        return await run_in_threadpool(_cloudinary_upload, data, kind)
    return await run_in_threadpool(_local_save, data, mime, kind)


async def delete(storage_key: str | None, *, provider: str | None, kind: str, resource_type: str | None = None) -> bool:
    """Remove a stored object by its key. Cloudinary uses the resource_type it returned at upload time
    (falls back to video/image from `kind` for rows saved before it was recorded). Returns False on failure."""
    if not storage_key:
        return False
    if provider == "cloudinary":
        if not settings.cloudinary_enabled:
            log.warning("cannot delete cloudinary object %s: Cloudinary is not configured", storage_key)
            return False
        rtype = resource_type or ("video" if kind == "video" else "image")
        return await run_in_threadpool(_cloudinary_delete, storage_key, rtype)
    return await run_in_threadpool(_local_delete, storage_key)
