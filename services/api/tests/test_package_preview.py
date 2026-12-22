"""Staff preview of draft packages (HANDOFF #4): GET /v1/packages/{id}/preview-token -> GET /public/packages/preview/{token}.
Needs Postgres."""
import base64
import json

import jwt

from app.core.config import settings
from app.core.security import create_preview_token
from tests.conftest import login

PREVIEW = "/public/packages/preview/{}"


def admin_headers(client):
    return login(client, settings.SUPERADMIN_EMAIL, settings.SUPERADMIN_PASSWORD)


def _draft(client, admin) -> dict:
    r = client.post("/v1/packages/1/duplicate", headers=admin)
    assert r.status_code == 201, r.text
    out = r.json()
    assert out["status"] == "draft"
    return out


def _assert_not_found(r):
    assert r.status_code == 404
    assert r.headers["cache-control"] == "no-store"
    assert "noindex" in r.headers["x-robots-tag"]


def test_preview_token_shows_draft_with_public_shape(client):
    admin = admin_headers(client)
    draft = _draft(client, admin)
    assert client.get(f"/public/packages/{draft['slug']}").status_code == 404  # still hidden publicly

    r = client.get(f"/v1/packages/{draft['id']}/preview-token", headers=admin)
    assert r.status_code == 200, r.text
    body = r.json()
    assert set(body) == {"token", "expires_at", "slug"} and body["slug"] == draft["slug"]

    res = client.get(PREVIEW.format(body["token"]))
    assert res.status_code == 200, res.text
    assert res.headers["cache-control"] == "no-store"
    assert "noindex" in res.headers["x-robots-tag"]
    out = res.json()
    assert out["id"] == draft["id"] and out["status"] == "draft"
    # identical shape to the public slug endpoint
    public = client.get("/public/packages/" + client.get("/v1/packages/1", headers=admin).json()["slug"]).json()
    assert set(out) == set(public)
    assert {"departures", "brochure_image", "faqs", "testimonials"} <= set(out)
    assert "policy_set_id" not in out and "brochure_url" not in out


def test_preview_allows_private_custom_trip(client):
    admin = admin_headers(client)
    lead = client.post("/v1/leads", json={"customer": {"name": "Preview Private", "phone": "+91 90000 55511"}},
                       headers=admin).json()
    trip = client.post(f"/v1/leads/{lead['id']}/custom-package", json={"from_package_id": 2}, headers=admin).json()
    token = client.get(f"/v1/packages/{trip['package_id']}/preview-token", headers=admin).json()["token"]
    r = client.get(PREVIEW.format(token))
    assert r.status_code == 200 and r.json()["visibility"] == "private"


def test_expired_preview_token_is_404(client):
    draft = _draft(client, admin_headers(client))
    token, _ = create_preview_token(draft["id"], minutes=-1)
    _assert_not_found(client.get(PREVIEW.format(token)))


def test_tampered_preview_token_is_404(client):
    admin = admin_headers(client)
    draft = _draft(client, admin)
    token = client.get(f"/v1/packages/{draft['id']}/preview-token", headers=admin).json()["token"]
    head, payload, sig = token.split(".")
    claims = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
    swapped = base64.urlsafe_b64encode(json.dumps(claims | {"pkg": 2}).encode()).rstrip(b"=").decode()
    _assert_not_found(client.get(PREVIEW.format(f"{head}.{swapped}.{sig}")))
    forged = jwt.encode(claims, "x" * 40, algorithm="HS256")  # right claims, wrong key
    _assert_not_found(client.get(PREVIEW.format(forged)))
    _assert_not_found(client.get(PREVIEW.format("not-a-token")))
    unknown, _ = create_preview_token(10_000_000)  # valid signature, missing package
    _assert_not_found(client.get(PREVIEW.format(unknown)))


def test_access_token_not_accepted_as_preview(client):
    admin = admin_headers(client)
    access = admin["Authorization"].removeprefix("Bearer ")
    _assert_not_found(client.get(PREVIEW.format(access)))
    # even an access-shaped token carrying a pkg claim is refused
    claims = jwt.decode(access, settings.SECRET_KEY, algorithms=["HS256"]) | {"pkg": 1}
    _assert_not_found(client.get(PREVIEW.format(jwt.encode(claims, settings.SECRET_KEY, algorithm="HS256"))))


def test_preview_token_not_accepted_as_bearer(client):
    admin = admin_headers(client)
    token = client.get("/v1/packages/1/preview-token", headers=admin).json()["token"]
    bearer = {"Authorization": f"Bearer {token}"}
    assert client.get("/v1/packages/1", headers=bearer).status_code == 401
    assert client.get("/v1/auth/me", headers=bearer).status_code == 401


def test_preview_token_requires_packages_view(client):
    admin = admin_headers(client)
    assert client.get("/v1/packages/1/preview-token").status_code == 401
    roles = client.get("/v1/roles", headers=admin).json()
    role = next(r for r in roles if r["name"] == "Sales Executive")
    detail = client.get(f"/v1/roles/{role['id']}", headers=admin).json()
    payload = {"name": detail["name"], "description": detail["description"]}
    reduced = [p for p in detail["permissions"] if p["module_key"] != "packages"]
    assert client.put(f"/v1/roles/{role['id']}", json=payload | {"permissions": reduced}, headers=admin).status_code == 200
    try:
        r = client.get("/v1/packages/1/preview-token", headers=login(client, "sales1@test.in"))
        assert r.status_code == 403
    finally:
        client.put(f"/v1/roles/{role['id']}", json=payload | {"permissions": detail["permissions"]}, headers=admin)
    assert client.get("/v1/packages/1/preview-token", headers=login(client, "sales1@test.in")).status_code == 200
