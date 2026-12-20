from app.core.config import settings
from tests.conftest import PASSWORD, login, user_id


def test_login_me_and_permissions(client):
    r = client.post("/v1/auth/login", json={"email": "sales1@test.in", "password": PASSWORD})
    body = r.json()
    assert body["permissions"]["leads"] == "l_v_c_u"
    assert body["scopes"]["leads"] == "own"
    assert settings.REFRESH_COOKIE_NAME in r.cookies
    me = client.get("/v1/auth/me", headers={"Authorization": f"Bearer {body['access_token']}"})
    assert me.status_code == 200 and me.json()["user"]["email"] == "sales1@test.in"


def test_wrong_password_and_no_token(client):
    assert client.post("/v1/auth/login", json={"email": "sales1@test.in", "password": "nope"}).status_code == 401
    assert client.get("/v1/leads").status_code == 401


def test_refresh_rotation_and_reuse_detection(client):
    r = client.post("/v1/auth/login", json={"email": "sales2@test.in", "password": PASSWORD, "remember": True})
    old = r.cookies[settings.REFRESH_COOKIE_NAME]
    r2 = client.post("/v1/auth/refresh")
    assert r2.status_code == 200
    new = r2.cookies[settings.REFRESH_COOKIE_NAME]
    assert new != old
    # replay the old (rotated) token -> family revoked
    client.cookies.set(settings.REFRESH_COOKIE_NAME, old, path="/")
    assert client.post("/v1/auth/refresh").status_code == 401
    client.cookies.set(settings.REFRESH_COOKIE_NAME, new, path="/")
    assert client.post("/v1/auth/refresh").status_code == 401  # whole family is dead


def test_disabled_user_rejected_immediately(client):
    admin = login(client, settings.SUPERADMIN_EMAIL, settings.SUPERADMIN_PASSWORD)
    sales = login(client, "editor@test.in")
    uid = user_id("editor@test.in")
    assert client.put(f"/v1/users/{uid}", json={"is_active": False}, headers=admin).status_code == 200
    assert client.get("/v1/packages", headers=sales).status_code == 401
    client.put(f"/v1/users/{uid}", json={"is_active": True}, headers=admin)


def test_permission_matrix(client):
    sales = login(client, "sales1@test.in")
    editor = login(client, "editor@test.in")
    assert client.get("/v1/packages", headers=sales).status_code == 200
    assert client.post("/v1/packages/1/status?status=draft", headers=sales).status_code == 403
    assert client.get("/v1/leads", headers=editor).status_code == 403
    assert client.get("/v1/users", headers=sales).status_code == 403
    assert client.get("/v1/site/pages", headers=editor).status_code == 200


def test_role_change_bumps_permissions(client):
    admin = login(client, settings.SUPERADMIN_EMAIL, settings.SUPERADMIN_PASSWORD)
    roles = client.get("/v1/roles", headers=admin).json()
    editor_role = next(r for r in roles if r["name"] == "Content Editor")
    detail = client.get(f"/v1/roles/{editor_role['id']}", headers=admin).json()
    perms = detail["permissions"] + [{"module_key": "leads", "can_list": True, "can_view": True, "scope": "own"}]
    r = client.put(f"/v1/roles/{editor_role['id']}", json={"name": detail["name"], "description": detail["description"], "permissions": perms}, headers=admin)
    assert r.status_code == 200
    editor = login(client, "editor@test.in")
    assert client.get("/v1/leads", headers=editor).status_code == 200
    # restore
    client.put(f"/v1/roles/{editor_role['id']}", json={"name": detail["name"], "description": detail["description"], "permissions": detail["permissions"]}, headers=admin)
