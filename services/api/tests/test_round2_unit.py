"""Pure unit tests for round 2 helpers (no database). Run alone with: pytest --noconftest tests/test_round2_unit.py"""
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import pytest

from app.core import storage
from app.services.catalogue import offer_active
from app.services.departures import effective_status, seats_left
from app.core.csv_safe import safe_cell, safe_row
from app.services.suppliers import cost_inr_paise
from app.services.tasks import IST, day_window

NOW = datetime(2027, 2, 10, 12, 0, tzinfo=timezone.utc)


def pkg(label="Valentine's", start=None, end=None):
    return SimpleNamespace(offer_label=label, offer_starts_at=start, offer_ends_at=end)


@pytest.mark.parametrize("p,expected", [
    (pkg(None), False),
    (pkg(""), False),
    (pkg(), True),  # open-ended
    (pkg(start=NOW - timedelta(days=1), end=NOW + timedelta(days=1)), True),
    (pkg(start=NOW + timedelta(hours=1)), False),  # not started
    (pkg(end=NOW - timedelta(seconds=1)), False),  # expired
])
def test_offer_active_window(p, expected):
    assert offer_active(p, NOW) is expected


def test_cost_inr_conversion():
    assert cost_inr_paise(125050, "USD", 83.5) == 10441675
    assert cost_inr_paise(9000000, "INR", 99) == 9000000  # INR ignores the rate
    assert cost_inr_paise(None, "USD", 83) is None
    assert cost_inr_paise(1, "EUR", 0.5) == 1  # half-up rounding


def test_csv_formula_injection_neutralised():
    assert safe_cell("=HYPERLINK(1)") == "'=HYPERLINK(1)"
    assert safe_cell("+919876543210") == "'+919876543210"  # phones too
    assert safe_row(["Bali DMC", None, 5, "@SUM(A1)"]) == ["Bali DMC", "", 5, "'@SUM(A1)"]


def test_departure_status_from_seats():
    d = SimpleNamespace(seats_total=20, seats_booked=17, status="open")
    assert seats_left(d) == 3 and effective_status(d) == "few_left"
    d.seats_booked = 20
    assert effective_status(d) == "sold_out"
    d.status = "closed"
    assert effective_status(d) == "closed"
    assert seats_left(SimpleNamespace(seats_total=None, seats_booked=0)) is None


def test_ist_day_window():
    late_utc = datetime(2027, 2, 10, 20, 0, tzinfo=timezone.utc)  # 01:30 IST on 11 Feb
    start, end = day_window(late_utc)
    assert start == datetime(2027, 2, 11, 0, 0, tzinfo=IST) and end - start == timedelta(days=1)


def test_delivery_url_only_touches_cloudinary_images():
    url = "https://res.cloudinary.com/demo/image/upload/v1712/apexora/image/abc.jpg"
    assert storage.delivery_url(url) == "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto/v1712/apexora/image/abc.jpg"
    assert storage.delivery_url(storage.delivery_url(url)) == storage.delivery_url(url)  # idempotent
    assert storage.delivery_url("https://res.cloudinary.com/demo/video/upload/v1/a.mp4").endswith("/video/upload/v1/a.mp4")
    assert storage.delivery_url("http://localhost:8000/media/uploads/a.jpg") == "http://localhost:8000/media/uploads/a.jpg"
    assert storage.delivery_url(None) is None


def _png() -> bytes:
    import io
    from PIL import Image
    buf = io.BytesIO()
    Image.new("RGB", (1, 1), (201, 164, 92)).save(buf, format="PNG")
    return buf.getvalue()


PNG_1PX = _png()


@pytest.fixture(autouse=True)
def _local_storage(monkeypatch):
    """Ignore any real Cloudinary keys in services/api/.env; tests opt in explicitly."""
    monkeypatch.setattr(storage.settings, "CLOUDINARY_CLOUD_NAME", "")
    monkeypatch.setattr(storage.settings, "ENV", "development")


def test_upload_validation_sniffs_real_type(monkeypatch):
    monkeypatch.setattr(storage.settings, "ENV", "development")
    assert storage.validate(PNG_1PX, "application/pdf") == "image/png"  # declared type ignored
    for bad in (b"<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>", b"<html>", b"x"):
        with pytest.raises(storage.StorageError) as e:
            storage.validate(bad, "image/jpeg")  # lying content_type does not help
        assert e.value.status_code == 415
    with pytest.raises(storage.StorageError):
        storage.validate(b"\x89PNG\r\n\x1a\n" + b"garbage" * 10, "image/png")  # PNG header but not decodable
    assert storage.sniff_header(b"\x00\x00\x00\x18ftypavif" + b"\x00" * 8) == "image/avif"
    assert storage.sniff_header(b"\x00\x00\x00\x18ftypisom" + b"\x00" * 8) == "video/mp4"
    pdf15 = b"%PDF-1.7\n" + b"0" * (15 * storage.MB)
    assert storage.validate(pdf15) == "application/pdf"  # local: 20 MB for PDFs
    assert "image/svg+xml" not in storage.ALLOWED_MIME
    monkeypatch.setattr(storage.settings, "CLOUDINARY_CLOUD_NAME", "c")
    monkeypatch.setattr(storage.settings, "CLOUDINARY_API_KEY", "k")
    monkeypatch.setattr(storage.settings, "CLOUDINARY_API_SECRET", "s")
    assert storage.provider_name() == "cloudinary"
    with pytest.raises(storage.StorageError) as e:
        storage.validate(pdf15)  # Cloudinary free: 10 MB
    assert e.value.status_code == 413


def test_production_refuses_local_storage(monkeypatch):
    monkeypatch.setattr(storage.settings, "ENV", "production")
    monkeypatch.setattr(storage.settings, "CLOUDINARY_CLOUD_NAME", "")
    with pytest.raises(storage.StorageError) as e:
        storage.ensure_configured()
    assert e.value.status_code == 503 and "Image storage not configured" in str(e.value)


@pytest.mark.anyio
async def test_local_storage_roundtrip(tmp_path, monkeypatch):
    monkeypatch.setattr(storage.settings, "MEDIA_ROOT", str(tmp_path))
    monkeypatch.setattr(storage.settings, "ENV", "development")
    obj = await storage.save(PNG_1PX, "image/png", "image")
    assert obj.provider == "local" and (obj.width, obj.height) == (1, 1)
    assert (tmp_path / obj.storage_key).exists()
    assert await storage.delete(obj.storage_key, provider="local", kind="image") is True
    assert not (tmp_path / obj.storage_key).exists()
    assert await storage.delete("../../etc/passwd", provider="local", kind="image") is False  # path traversal refused


def test_cloudinary_upload_and_delete_by_public_id(monkeypatch):
    calls = {}

    class FakeUploader:
        @staticmethod
        def upload(file, **kw):
            calls["upload"] = kw
            return {"secure_url": "https://res.cloudinary.com/c/image/upload/v1/apexora/image/x.jpg",
                    "public_id": "apexora/image/x", "width": 800, "height": 600, "bytes": 1234, "resource_type": "image"}

        @staticmethod
        def destroy(public_id, **kw):
            calls["destroy"] = (public_id, kw)
            return {"result": "ok"}

    monkeypatch.setattr(storage, "_cloudinary", lambda: FakeUploader)
    monkeypatch.setattr(storage.settings, "CLOUDINARY_FOLDER", "apexora")
    obj = storage._cloudinary_upload(b"img", "image")
    assert calls["upload"]["folder"] == "apexora/image" and calls["upload"]["resource_type"] == "auto"
    assert obj.storage_key == "apexora/image/x" and obj.width == 800 and obj.resource_type == "image"
    assert storage._cloudinary_delete(obj.storage_key, obj.resource_type) is True
    assert calls["destroy"][0] == "apexora/image/x" and calls["destroy"][1]["resource_type"] == "image"


def test_brochure_inclusions_validated():
    from pydantic import ValidationError
    from app.schemas.catalogue import PackageIn
    ok = PackageIn(destination_id=1, title="Bali escape", nights=4, days=5, brochure_inclusions=["flights", "visa", "flights"],
                   departure_cities=[" Delhi ", "Delhi", ""])
    assert ok.brochure_inclusions == ["flights", "visa"] and ok.departure_cities == ["Delhi"]
    with pytest.raises(ValidationError):
        PackageIn(destination_id=1, title="Bali escape", nights=4, days=5, brochure_inclusions=["spa"])
    with pytest.raises(ValidationError):
        PackageIn(destination_id=1, title="Bali escape", nights=4, days=5, brochure_tagline="x" * 41)


def test_offer_active_with_mixed_offsets():
    """ERP sends local start/end of day with +05:30; comparison must be by instant, not wall clock."""
    ist = timezone(timedelta(hours=5, minutes=30))
    p = pkg(start=datetime(2027, 2, 10, 0, 0, tzinfo=ist), end=datetime(2027, 2, 14, 23, 59, 59, tzinfo=ist))
    assert offer_active(p, datetime(2027, 2, 14, 18, 0, tzinfo=timezone.utc)) is True  # 23:30 IST on the 14th
    assert offer_active(p, datetime(2027, 2, 14, 18, 30, tzinfo=timezone.utc)) is False  # 00:00 IST on the 15th
    assert offer_active(p, datetime(2027, 2, 9, 18, 29, tzinfo=timezone.utc)) is False  # 23:59 IST on the 9th
    assert offer_active(p, datetime(2027, 2, 9, 18, 30, tzinfo=timezone.utc)) is True  # 00:00 IST on the 10th
    naive = pkg(end=datetime(2027, 2, 14, 12, 0))  # treated as UTC, never a TypeError
    assert offer_active(naive, datetime(2027, 2, 14, 11, 0, tzinfo=timezone.utc)) is True


def test_package_offer_dates_without_offset_are_india_time():
    from app.schemas.catalogue import PackageIn
    p = PackageIn(destination_id=1, title="Valentine Himachal", nights=4, days=5,
                  offer_starts_at="2027-02-10T00:00:00", offer_ends_at="2027-02-14T23:59:59+05:30")
    assert p.offer_starts_at.utcoffset() == timedelta(hours=5, minutes=30)
    assert p.offer_ends_at.utcoffset() == timedelta(hours=5, minutes=30)


def test_site_health_schema_accepts_service_shape():
    from app.schemas.content import SiteHealth
    from app.services.site_health import section_state
    page = SimpleNamespace(sections=[SimpleNamespace(type="testimonials", is_visible=False)])
    assert section_state(page, "testimonials") == "hidden"
    assert section_state(page, "offers") == "missing" and section_state(None, "offers") == "missing"
    SiteHealth.model_validate({
        "homepage": {"exists": True, "is_published": True, "page_id": 1, "sections": {"testimonials": "hidden"}},
        "testimonials": {"published": 2, "with_photos": 1}, "storage": {"provider": "local", "persistent": False},
        "revalidation": {"at": None, "ok": None, "status": None, "error": None, "tags": []},
        "warnings": [{"code": "TESTIMONIALS_SECTION_HIDDEN", "message": "..."}],
    })


def test_reserved_idempotency_keys_are_ignored():
    from app.services.enquiry import public_key
    assert public_key("lead:12") is None and public_key("LEAD:12") is None and public_key("internal:x") is None
    assert public_key(" 8c1f-uuid ") == "8c1f-uuid"


def test_url_validator():
    from pydantic import ValidationError
    from app.schemas.content import TestimonialIn
    ok = TestimonialIn(name="A", quote="B", photos=["https://x.test/a.jpg", "/img/a.webp"], image_url=" ")
    assert ok.photos == ["https://x.test/a.jpg", "/img/a.webp"] and ok.image_url is None
    for bad in ("javascript:alert(1)", "data:image/png;base64,AA", "//evil.test/a.jpg", "ftp://x/a"):
        with pytest.raises(ValidationError):
            TestimonialIn(name="A", quote="B", photos=[bad])


def test_departure_in_validates_seats():
    from pydantic import ValidationError
    from app.schemas.catalogue import DepartureIn
    assert DepartureIn(start_date="2027-05-01", seats_total=20, seats_booked=5).seats_booked == 5
    for bad in ({"seats_total": 10, "seats_booked": 11}, {"seats_total": -1}, {"seats_booked": -2}, {"status": "weird"}):
        with pytest.raises(ValidationError):
            DepartureIn(start_date="2027-05-01", **bad)


def test_body_limit_middleware():
    from fastapi import FastAPI, Request
    from fastapi.testclient import TestClient
    from app.core.body_limit import BodyLimitMiddleware, MediaHeadersMiddleware

    app = FastAPI()

    @app.post("/v1/media")
    async def up(request: Request):
        return {"n": len(await request.body())}

    @app.get("/media/x.txt")
    def served():
        return {"ok": True}

    app.add_middleware(BodyLimitMiddleware, limits={"/v1/media": 100})
    app.add_middleware(MediaHeadersMiddleware, prefix="/media")
    c = TestClient(app)
    assert c.post("/v1/media", content=b"x" * 50).json() == {"n": 50}
    assert c.post("/v1/media", content=b"x" * 101).status_code == 413
    r = c.get("/media/x.txt")
    assert r.headers["x-content-type-options"] == "nosniff" and r.headers["content-security-policy"] == "sandbox"
