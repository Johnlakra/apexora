"""Round 2 (PLAN.md section 15): idempotent enquiries, offers, private trips, suppliers, tasks. Needs Postgres."""
from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app.core.config import settings
from app.db.session import SessionLocal
from app.models import Lead, LeadActivity
from tests.conftest import login, user_id

SEL = {"package_slug": "vietnam-grand-discovery-9n", "hotel_class": 4, "adults": 2}


def enquiry(phone: str, **extra) -> dict:
    return {"name": "Round Two", "phone": phone, "email": None, "consent": True, "selection": SEL, **extra}


def lead_count() -> int:
    with SessionLocal() as db:
        return len(db.scalars(select(Lead.id)).all())


def admin_headers(client):
    return login(client, settings.SUPERADMIN_EMAIL, settings.SUPERADMIN_PASSWORD)


def test_idempotent_enquiry_returns_first_result(client):
    body = enquiry("+91 90000 11111")
    first = client.post("/public/enquiries", json=body, headers={"Idempotency-Key": "form-abc-1"})
    assert first.status_code == 201, first.text
    before = lead_count()
    again = client.post("/public/enquiries", json=body, headers={"Idempotency-Key": "form-abc-1"})
    assert again.status_code in (200, 201)
    assert again.json() == first.json() and again.json()["quote_token"]
    assert lead_count() == before
    # client_ref in the body works the same when a header can't be set
    a = client.post("/public/enquiries", json=enquiry("+91 90000 22222", client_ref="ref-xyz"))
    b = client.post("/public/enquiries", json=enquiry("+91 90000 22222", client_ref="ref-xyz"))
    assert a.json()["lead_code"] == b.json()["lead_code"]


def test_repeat_enquiry_is_folded_into_first_lead(client):
    first = client.post("/public/enquiries", json=enquiry("+91 90000 33333")).json()
    before = lead_count()
    second = client.post("/public/enquiries", json=enquiry("90000 33333", message="Did it go through?")).json()
    assert second["lead_code"] == first["lead_code"]
    assert second["quote_token"] is None and second["pdf_url"] is None  # no token without the original key
    assert lead_count() == before
    with SessionLocal() as db:
        lead = db.scalar(select(Lead).where(Lead.code == first["lead_code"]))
        notes = db.scalars(select(LeadActivity.body).where(LeadActivity.lead_id == lead.id)).all()
    assert any(n and n.startswith("Repeat enquiry") for n in notes)
    # a different package is a genuinely new enquiry
    other = client.post("/public/enquiries", json=enquiry("+91 90000 33333", selection={**SEL, "package_slug": "grand-europe-15n"})).json()
    assert other["lead_code"] != first["lead_code"]


def test_erp_create_is_idempotent(client):
    admin = admin_headers(client)
    hdr = admin | {"Idempotency-Key": "faq-dbl-click"}
    body = {"question": "Is it idempotent?", "answer": "Yes"}
    a = client.post("/v1/faqs", json=body, headers=hdr)
    b = client.post("/v1/faqs", json=body, headers=hdr)
    assert a.status_code == b.status_code == 201 and a.json()["id"] == b.json()["id"]


def _package_body(client, headers, package_id=1):
    full = client.get(f"/v1/packages/{package_id}", headers=headers).json()
    drop = ("id", "uuid", "status", "destination_name", "destination_slug", "is_international", "route", "policies",
            "offer_active", "brochure_image")
    return {k: v for k, v in full.items() if k not in drop}


def test_offer_window_controls_offer_active(client):
    admin = admin_headers(client)
    now = datetime.now(timezone.utc)
    body = _package_body(client, admin) | {"offer_label": "Valentine's special",
                                           "offer_starts_at": (now - timedelta(days=1)).isoformat(),
                                           "offer_ends_at": (now + timedelta(days=1)).isoformat()}
    assert client.put("/v1/packages/1", json=body, headers=admin).status_code == 200
    slug = client.get("/v1/packages/1", headers=admin).json()["slug"]
    assert client.get(f"/public/packages/{slug}").json()["offer_active"] is True
    assert slug in [p["slug"] for p in client.get("/public/packages?offer=true").json()]
    body |= {"offer_ends_at": (now - timedelta(hours=1)).isoformat(), "offer_starts_at": (now - timedelta(days=2)).isoformat()}
    assert client.put("/v1/packages/1", json=body, headers=admin).status_code == 200
    assert client.get(f"/public/packages/{slug}").json()["offer_active"] is False
    assert slug not in [p["slug"] for p in client.get("/public/packages?offer=true").json()]
    bad = body | {"offer_ends_at": (now - timedelta(days=3)).isoformat()}
    assert client.put("/v1/packages/1", json=bad, headers=admin).status_code == 422


def test_private_custom_trip_hidden_from_public(client):
    admin = admin_headers(client)
    lead = client.post("/v1/leads", json={"customer": {"name": "Mrs Kapoor", "phone": "+91 90000 44444"}}, headers=admin).json()
    r = client.post(f"/v1/leads/{lead['id']}/custom-package", json={"from_package_id": 2}, headers=admin)
    assert r.status_code == 201, r.text
    out = r.json()
    assert out["visibility"] == "private" and out["title"].startswith("Mrs Kapoor — ")
    pkg_id, slug = out["package_id"], out["slug"]
    client.post(f"/v1/packages/{pkg_id}/status?status=published", headers=admin)  # even when published
    assert client.get(f"/public/packages/{slug}").status_code == 404
    assert slug not in [p["slug"] for p in client.get("/public/packages?limit=200").json()]
    assert client.post("/public/price-quote", json={"package_slug": slug}).status_code == 404
    # ...but staff can quote it and the customer's token link works
    q = client.post(f"/v1/leads/{lead['id']}/quotes", json={"selection": {"package_id": pkg_id, "hotel_class": 4}}, headers=admin)
    assert q.status_code == 201, q.text
    assert client.get(f"/public/quotes/{q.json()['share_token']}?track=false").status_code == 200
    blank = client.post(f"/v1/leads/{lead['id']}/custom-package", json={}, headers=admin).json()
    assert blank["title"] == "Mrs Kapoor — Custom trip"


def test_supplier_quotes_select_cost_and_margin_visibility(client):
    admin = admin_headers(client)
    sup = client.post("/v1/suppliers", json={"name": "Bali DMC", "type": "dmc", "destinations": ["Bali"]}, headers=admin).json()
    sup2 = client.post("/v1/suppliers", json={"name": "Island Tours", "type": "dmc"}, headers=admin).json()
    s1 = user_id("sales1@test.in")
    lead = client.post("/v1/leads", json={"customer": {"name": "Cost Test", "phone": "+91 90000 55555"},
                                           "assigned_to": s1, "customer_type": "b2b"}, headers=admin).json()
    assert lead["customer_type"] == "b2b"
    usd = client.post(f"/v1/leads/{lead['id']}/supplier-quotes", json={
        "supplier_id": sup["id"], "service": "Land package", "currency": "USD", "amount_minor": 125050, "fx_rate": 83.5,
        "status": "received"}, headers=admin).json()
    assert usd["cost_inr_paise"] == round(125050 * 83.5)  # USD 1,250.50 x 83.5 = INR 104,416.75
    inr = client.post(f"/v1/leads/{lead['id']}/supplier-quotes", json={
        "supplier_id": sup2["id"], "service": "land package", "amount_minor": 9000000}, headers=admin).json()
    assert inr["cost_inr_paise"] == 9000000
    rows = client.post(f"/v1/supplier-quotes/{inr['id']}/select", headers=admin).json()
    status = {r["id"]: r["status"] for r in rows}
    assert status == {inr["id"]: "selected", usd["id"]: "rejected"}

    quote = client.post(f"/v1/leads/{lead['id']}/quotes", json={"selection": SEL}, headers=admin).json()
    assert quote["cost_paise"] == 9000000 and quote["cost_source"] == "suppliers"
    assert quote["margin_paise"] == quote["price_breakdown"]["subtotal_paise"] - 9000000
    manual = client.put(f"/v1/quotes/{quote['id']}/cost", json={"cost_paise": 8000000}, headers=admin).json()
    assert manual["cost_paise"] == 8000000 and manual["cost_source"] == "manual"

    editor = login(client, "editor@test.in")
    assert client.get("/v1/suppliers", headers=editor).status_code == 403
    sales = login(client, "sales1@test.in")
    assert "cost_paise" in client.get(f"/v1/quotes/{quote['id']}", headers=sales).json()  # Sales has suppliers:view


def _without_supplier_rights(client, admin):
    roles = client.get("/v1/roles", headers=admin).json()
    role = next(r for r in roles if r["name"] == "Sales Executive")
    detail = client.get(f"/v1/roles/{role['id']}", headers=admin).json()
    payload = {"name": detail["name"], "description": detail["description"]}
    reduced = [p for p in detail["permissions"] if p["module_key"] != "suppliers"]
    assert client.put(f"/v1/roles/{role['id']}", json=payload | {"permissions": reduced}, headers=admin).status_code == 200
    return lambda: client.put(f"/v1/roles/{role['id']}", json=payload | {"permissions": detail["permissions"]}, headers=admin)


def test_quote_cost_hidden_without_suppliers_view(client):
    """Self-contained: creates its own lead + quote (no dependence on test order)."""
    admin = admin_headers(client)
    s1 = user_id("sales1@test.in")
    lead = client.post("/v1/leads", json={"customer": {"name": "Hidden Cost", "phone": "+91 90000 77777"},
                                           "assigned_to": s1}, headers=admin).json()
    restore = _without_supplier_rights(client, admin)
    try:
        sales = login(client, "sales1@test.in")
        hdr = sales | {"Idempotency-Key": "hidden-cost-q"}
        created = client.post(f"/v1/leads/{lead['id']}/quotes", json={"selection": SEL}, headers=hdr).json()
        replayed = client.post(f"/v1/leads/{lead['id']}/quotes", json={"selection": SEL}, headers=hdr).json()
        detail = client.get(f"/v1/quotes/{created['id']}", headers=sales).json()
        listed = client.get(f"/v1/leads/{lead['id']}/quotes", headers=sales).json()
        for out in (created, replayed, detail, *listed):
            assert not {"cost_paise", "margin_paise", "cost_source", "selling_paise"} & set(out)
        assert client.get(f"/v1/leads/{lead['id']}/supplier-quotes", headers=sales).status_code == 403
    finally:
        restore()


def test_sales_cannot_read_other_reps_supplier_quotes(client):
    admin = admin_headers(client)
    sup = client.post("/v1/suppliers", json={"name": "Scope DMC"}, headers=admin).json()
    lead = client.post("/v1/leads", json={"customer": {"name": "Scope Test", "phone": "+91 90000 88888"},
                                           "assigned_to": user_id("sales2@test.in")}, headers=admin).json()
    sq = client.post(f"/v1/leads/{lead['id']}/supplier-quotes", json={"supplier_id": sup["id"], "service": "Hotels"}, headers=admin).json()
    s1 = login(client, "sales1@test.in")
    assert client.get(f"/v1/leads/{lead['id']}/supplier-quotes", headers=s1).status_code == 404
    assert client.patch(f"/v1/supplier-quotes/{sq['id']}", json={"notes": "x"}, headers=s1).status_code == 404


def test_idempotency_keys_are_per_user(client):
    admin, editor = admin_headers(client), login(client, "editor@test.in")
    body = {"question": "Same key, other user?", "answer": "Different rows"}
    a = client.post("/v1/faqs", json=body, headers=admin | {"Idempotency-Key": "shared-key"}).json()
    b = client.post("/v1/faqs", json=body, headers=editor | {"Idempotency-Key": "shared-key"}).json()
    assert a["id"] != b["id"]


def test_reserved_lead_key_never_returns_someone_elses_token(client):
    victim = client.post("/public/enquiries", json=enquiry("+91 90001 00001")).json()
    with SessionLocal() as db:
        victim_id = db.scalar(select(Lead.id).where(Lead.code == victim["lead_code"]))
    attacker = client.post("/public/enquiries", json=enquiry("+91 90001 00002"), headers={"Idempotency-Key": f"lead:{victim_id}"}).json()
    assert attacker["lead_code"] != victim["lead_code"] and attacker["quote_token"] != victim["quote_token"]


def test_folding_rules_destination_window_and_changed_selection(client):
    no_pkg = {"name": "Fold", "phone": "+91 90001 00003", "consent": True, "destination_slug": "bali"}
    a = client.post("/public/enquiries", json=no_pkg).json()
    assert client.post("/public/enquiries", json=no_pkg).json()["lead_code"] == a["lead_code"]  # same destination folds
    other = client.post("/public/enquiries", json=no_pkg | {"destination_slug": "dubai"}).json()
    assert other["lead_code"] != a["lead_code"]  # different destination = new lead
    with SessionLocal() as db:  # push the first lead outside the 10 minute window
        lead = db.scalar(select(Lead).where(Lead.code == a["lead_code"]))
        lead.created_at = datetime.now(timezone.utc) - timedelta(minutes=11)
        db.commit()
    assert client.post("/public/enquiries", json=no_pkg).json()["lead_code"] != a["lead_code"]
    first = client.post("/public/enquiries", json=enquiry("+91 90001 00004")).json()
    changed = client.post("/public/enquiries", json=enquiry("+91 90001 00004", selection={**SEL, "adults": 3})).json()
    assert changed["lead_code"] == first["lead_code"] and changed["quote_token"] not in (None, first["quote_token"])
    with SessionLocal() as db:
        lead = db.scalar(select(Lead).where(Lead.code == first["lead_code"]))
        meta = db.scalars(select(LeadActivity.meta).where(LeadActivity.lead_id == lead.id, LeadActivity.type == "note")).all()
    assert any(m and m.get("selection", {}).get("adults") == 3 for m in meta)


def test_private_packages_absent_everywhere_public(client):
    admin = admin_headers(client)
    lead = client.post("/v1/leads", json={"customer": {"name": "Private Everywhere", "phone": "+91 90001 00005"}}, headers=admin).json()
    out = client.post(f"/v1/leads/{lead['id']}/custom-package", json={"from_package_id": 2}, headers=admin).json()
    assert client.get(f"/v1/leads/{lead['id']}", headers=admin).json()["package_id"] == out["package_id"]  # item 8
    full = client.get(f"/v1/packages/{out['package_id']}", headers=admin).json()
    before = {d["slug"]: d["package_count"] for d in client.get("/public/destinations").json()}
    client.post(f"/v1/packages/{out['package_id']}/status?status=published", headers=admin)
    after = {d["slug"]: d["package_count"] for d in client.get("/public/destinations").json()}
    assert before == after
    assert all(d["package"]["slug"] != out["slug"] for d in client.get("/public/departures").json())
    home = client.get("/public/pages/home").json()
    assert out["slug"] not in str(home)
    dest = client.get(f"/public/destinations/{full['destination_slug']}").json()
    assert all(p["slug"] != out["slug"] for p in dest["packages"])
    assert client.post(f"/v1/leads/{lead['id']}/custom-package", json={}, headers=login(client, "sales1@test.in")).json()["detail"] \
        == "Ask an admin to create custom trips"


def test_departure_ids_stable_and_seats_booked_kept_on_save(client):
    admin = admin_headers(client)
    body = _package_body(client, admin, 2)
    body["departures"] = [{"start_date": "2030-05-01", "seats_total": 20, "seats_booked": 0, "status": "open"}]
    dep = client.put("/v1/packages/2", json=body, headers=admin).json()["departures"][0]
    assert client.patch(f"/v1/departures/{dep['id']}", json={"seats_booked": 7}, headers=admin).json()["seats_booked"] == 7
    stale = _package_body(client, admin, 2)
    stale["departures"][0]["seats_booked"] = 0  # editor opened before the booking
    saved = client.put("/v1/packages/2", json=stale, headers=admin).json()["departures"][0]
    assert saved["id"] == dep["id"] and saved["seats_booked"] == 7
    bad = _package_body(client, admin, 2)
    bad["departures"][0] |= {"seats_total": 5, "seats_booked": 6}
    assert client.put("/v1/packages/2", json=bad, headers=admin).status_code == 422
    copy = client.post("/v1/packages/2/duplicate", headers=admin).json()
    assert all(d["seats_booked"] == 0 for d in copy["departures"])


def test_media_rejects_wrong_type_and_size(client):
    admin = admin_headers(client)
    svg = b"<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"
    assert client.post("/v1/media", files={"file": ("x.png", svg, "image/png")}, headers=admin).status_code == 415
    big = b"\xff\xd8\xff" + b"0" * (10 * 1024 * 1024)
    assert client.post("/v1/media", files={"file": ("big.jpg", big, "image/jpeg")}, headers=admin).status_code == 413
    huge = b"0" * (26 * 1024 * 1024)
    assert client.post("/v1/media", files={"file": ("huge.pdf", huge, "application/pdf")}, headers=admin).status_code == 413


def test_task_syncs_lead_follow_up(client):
    admin = admin_headers(client)
    lead = client.post("/v1/leads", json={"customer": {"name": "Follow Up", "phone": "+91 90001 00006"}}, headers=admin).json()
    due = datetime.now(timezone.utc) + timedelta(days=2)
    t = client.post("/v1/tasks", json={"title": "Call", "due_at": due.isoformat(), "lead_id": lead["id"]}, headers=admin).json()
    got = client.get(f"/v1/leads/{lead['id']}", headers=admin).json()["next_follow_up_at"]
    assert datetime.fromisoformat(got) == datetime.fromisoformat(t["due_at"])
    client.patch(f"/v1/tasks/{t['id']}", json={"done": True}, headers=admin)
    assert client.get(f"/v1/leads/{lead['id']}", headers=admin).json()["next_follow_up_at"] is None


def test_task_scope_and_when_filters(client):
    s1, s2 = login(client, "sales1@test.in"), login(client, "sales2@test.in")
    now = datetime.now(timezone.utc)
    t = client.post("/v1/tasks", json={"title": "Share Bali package", "due_at": (now - timedelta(minutes=5)).isoformat()},
                    headers=s1 | {"Idempotency-Key": "task-1"})
    assert t.status_code == 201, t.text
    dup = client.post("/v1/tasks", json={"title": "Share Bali package", "due_at": (now - timedelta(minutes=5)).isoformat()},
                      headers=s1 | {"Idempotency-Key": "task-1"})
    assert dup.json()["id"] == t.json()["id"]
    task = t.json()
    assert task["assigned_to"] == user_id("sales1@test.in") and task["is_overdue"]
    client.post("/v1/tasks", json={"title": "Call next week", "due_at": (now + timedelta(days=7)).isoformat(),
                                   "assigned_to": user_id("sales2@test.in")}, headers=s1)  # no assign right -> self
    overdue = client.get("/v1/tasks?when=overdue", headers=s1).json()
    assert [x["id"] for x in overdue["items"]] == [task["id"]]
    assert client.get("/v1/tasks?when=upcoming", headers=s1).json()["total"] == 1
    assert client.get("/v1/tasks", headers=s2).json()["total"] == 0  # own scope
    assert client.patch(f"/v1/tasks/{task['id']}", json={"done": True}, headers=s2).status_code == 404
    done = client.patch(f"/v1/tasks/{task['id']}", json={"done": True}, headers=s1).json()
    assert done["is_done"] and not done["is_overdue"]
    summary = client.get("/v1/tasks/summary", headers=s1).json()
    assert summary["overdue"] == 0 and summary["attention"] >= summary["overdue"]
    assert client.get("/v1/tasks?when=done", headers=s1).json()["items"][0]["id"] == task["id"]
    admin = admin_headers(client)
    assert client.get("/v1/tasks", headers=admin).json()["total"] >= 2  # all scope
    assert "tasks_overdue" in client.get("/v1/dashboard/summary", headers=admin).json()
    assert client.delete(f"/v1/tasks/{task['id']}", headers=s2).status_code == 404


def test_testimonials_with_photos_and_site_health(client):
    admin = admin_headers(client)
    pkg = client.get("/v1/packages/2", headers=admin).json()
    t = client.post("/v1/testimonials", json={"name": "Anita", "quote": "Loved it", "package_id": 2,
                                              "photos": ["https://res.cloudinary.com/x/image/upload/v1/a.jpg"],
                                              "travel_month": "May 2026"}, headers=admin)
    assert t.status_code == 201, t.text
    assert t.json()["destination_id"] == pkg["destination_id"]
    detail = client.get(f"/public/packages/{pkg['slug']}").json()
    assert detail["testimonials"][0]["photos"] == ["https://res.cloudinary.com/x/image/upload/f_auto,q_auto/v1/a.jpg"]
    page = client.get(f"/public/testimonials?package={pkg['slug']}").json()
    assert page["total"] == 1
    health = client.get("/v1/site/health", headers=admin).json()
    assert health["testimonials"]["published"] >= 1 and "sections" in health["homepage"]


def test_public_departures(client):
    r = client.get("/public/departures")
    assert r.status_code == 200
    for d in r.json():
        assert d["start_date"] >= datetime.now().date().isoformat() and d["package"]["slug"]
    admin = admin_headers(client)
    assert client.get("/v1/departures?include_past=true", headers=admin).status_code == 200


def test_attention_counts_each_task_once(client):
    s2 = login(client, "sales2@test.in")
    now = datetime.now(timezone.utc)
    client.post("/v1/tasks", json={"title": "Overdue from yesterday", "due_at": (now - timedelta(days=1)).isoformat()}, headers=s2)
    client.post("/v1/tasks", json={"title": "Overdue earlier", "due_at": (now - timedelta(minutes=1)).isoformat()}, headers=s2)
    client.post("/v1/tasks", json={"title": "Next week", "due_at": (now + timedelta(days=7)).isoformat()}, headers=s2)
    s = client.get("/v1/tasks/summary", headers=s2).json()
    open_due = [t for t in client.get("/v1/tasks", headers=s2).json()["items"] if not t["is_done"]]
    from app.services.tasks import day_window
    _, end = day_window()
    expected = sum(1 for t in open_due if datetime.fromisoformat(t["due_at"]) < end)
    assert s["attention"] == expected and s["overdue"] >= 2 and s["upcoming"] >= 1


def test_quote_preview_private_package_and_quote_idempotency(client):
    admin = admin_headers(client)
    lead = client.post("/v1/leads", json={"customer": {"name": "Preview Test", "phone": "+91 90000 66666"}}, headers=admin).json()
    pkg = client.post(f"/v1/leads/{lead['id']}/custom-package", json={"from_package_id": 2}, headers=admin).json()
    sel = {"package_id": pkg["package_id"], "hotel_class": 4, "adults": 2}
    r = client.post("/v1/quotes/preview", json=sel, headers=admin)
    assert r.status_code == 200 and r.json()["total_paise"] > 0
    assert client.post("/public/price-quote", json=sel).status_code == 404  # private: website can't price it
    assert client.post("/v1/quotes/preview", json=sel, headers=login(client, "editor@test.in")).status_code == 403
    hdr = admin | {"Idempotency-Key": "quote-dbl"}
    a = client.post(f"/v1/leads/{lead['id']}/quotes", json={"selection": sel}, headers=hdr).json()
    b = client.post(f"/v1/leads/{lead['id']}/quotes", json={"selection": sel}, headers=hdr).json()
    assert a["id"] == b["id"] and a["share_token"] == b["share_token"]


def test_supplier_destination_filter_and_search(client):
    admin = admin_headers(client)
    client.post("/v1/suppliers", json={"name": "Ubud Stays", "type": "hotel", "destinations": ["Bali", "Lombok"]}, headers=admin)
    client.post("/v1/suppliers", json={"name": "Balinese Arts", "type": "activity", "destinations": ["Java"]}, headers=admin)
    names = [s["name"] for s in client.get("/v1/suppliers?destination=bali", headers=admin).json()["items"]]
    assert "Ubud Stays" in names and "Balinese Arts" not in names
    assert "Ubud Stays" in [s["name"] for s in client.get("/v1/suppliers?q=lombok", headers=admin).json()["items"]]


def test_package_options_and_site_health_shape(client):
    admin = admin_headers(client)
    rows = client.get("/v1/packages/options", headers=admin).json()
    assert rows and set(rows[0]) == {"id", "title", "slug", "nights", "status", "visibility", "destination_id"}
    assert all(r["visibility"] == "private" for r in client.get("/v1/packages/options?visibility=private", headers=admin).json())
    h = client.get("/v1/site/health", headers=admin).json()
    assert set(h) == {"homepage", "testimonials", "storage", "revalidation", "warnings"}


def test_leads_filter_by_customer_type(client):
    admin = admin_headers(client)
    b2b = client.post("/v1/leads", json={"customer": {"name": "Agent Filter", "phone": "+91 90000 77001"},
                                         "customer_type": "b2b"}, headers=admin).json()
    b2c = client.post("/v1/leads", json={"customer": {"name": "Direct Filter", "phone": "+91 90000 77002"}},
                      headers=admin).json()
    only_b2b = {r["id"] for r in client.get("/v1/leads?customer_type=b2b&page_size=200", headers=admin).json()["items"]}
    only_b2c = {r["id"] for r in client.get("/v1/leads?customer_type=b2c&page_size=200", headers=admin).json()["items"]}
    assert b2b["id"] in only_b2b and b2b["id"] not in only_b2c
    assert b2c["id"] in only_b2c and b2c["id"] not in only_b2b
    assert client.get("/v1/leads?customer_type=agent", headers=admin).status_code == 422
