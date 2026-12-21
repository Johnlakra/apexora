from app.core.config import settings
from tests.conftest import login, user_id

ENQ = {
    "name": "Priya Sharma", "phone": "98765 43210", "email": "priya@example.com", "city": "Jalandhar",
    "travel_month": "2027-05", "budget_band": "2-3L", "message": "Honeymoon", "consent": True,
    "utm_source": "instagram", "utm_campaign": "launch",
    "selection": {"package_slug": "grand-europe-15n", "hotel_class": 4, "adults": 2, "child_ages": [7],
                  "options": ["disneyland", "jungfraujoch"]},
}


def test_public_catalogue(client):
    site = client.get("/public/site").json()
    assert {n["key"] for n in site["navigation"]} == {"international", "domestic"}
    home = client.get("/public/pages/home").json()
    sj = next(s for s in home["sections"] if s["type"] == "signature_journeys")
    assert [p["slug"] for p in sj["props"]["packages"]][0] == "grand-europe-15n"
    pkg = client.get("/public/packages/grand-europe-15n").json()
    assert pkg["route"].startswith("London 3N · Paris 3N")
    assert len(pkg["stops"]) == 9 and pkg["policies"]
    assert client.get("/public/packages?region=domestic").json()[0]["destination_slug"] == "char-dham"


def test_price_quote_matches_engine(client):
    r = client.post("/public/price-quote", json=ENQ["selection"]).json()
    adult, child = 420000_00, 375000_00
    disney = 2 * 9500_00 + 8500_00
    jungfrau = 2 * 19500_00 + 9800_00
    assert r["subtotal_paise"] == 2 * adult + child + disney + jungfrau
    assert r["tcs_paise"] == round(r["subtotal_paise"] * 0.02)
    assert "louvre" not in r["selected_options"]


def test_enquiry_creates_lead_quote_and_scoping(client):
    admin = login(client, settings.SUPERADMIN_EMAIL, settings.SUPERADMIN_PASSWORD)
    s1, s2 = user_id("sales1@test.in"), user_id("sales2@test.in")
    client.put("/v1/site/settings/lead_assignment", json={"value": {"mode": "round_robin", "user_ids": [s1, s2], "last_index": -1}}, headers=admin)
    r = client.post("/public/enquiries", json=ENQ)
    assert r.status_code == 201, r.text
    out = r.json()
    assert out["lead_code"].startswith("APX-") and out["quote_token"]
    q = client.get(f"/public/quotes/{out['quote_token']}").json()
    assert q["customer"]["name"] == "Priya Sharma"
    day6 = next(d for d in q["snapshot"]["days"] if d["day_number"] == 6)
    assert [o["key"] for o in day6["options"]] == ["disneyland"]
    assert len(q["snapshot"]["hotels"]) == 9

    sales1, sales2 = login(client, "sales1@test.in"), login(client, "sales2@test.in")
    leads1 = client.get("/v1/leads", headers=sales1).json()
    assert leads1["total"] == 1 and leads1["items"][0]["customer"]["phone"] == "+919876543210"
    lead_id = leads1["items"][0]["id"]
    assert leads1["items"][0]["utm_source"] == "instagram"
    assert client.get(f"/v1/leads/{lead_id}", headers=sales2).status_code == 404  # out of scope
    # second enquiry -> round robin to sales2, same customer deduped
    r2 = client.post("/public/enquiries", json={**ENQ, "selection": None, "destination_slug": "vietnam", "phone": "+91 98765-43210"})
    assert client.get("/v1/leads", headers=sales2).json()["total"] == 1
    custs = client.get("/v1/customers?q=Priya", headers=admin).json()
    assert custs["total"] == 1

    # stage rules + activities
    assert client.post(f"/v1/leads/{lead_id}/stage", json={"stage": "lost"}, headers=sales1).status_code == 422
    assert client.post(f"/v1/leads/{lead_id}/activities", json={"type": "call", "body": "Spoke, wants May"}, headers=sales1).status_code == 201
    lead = client.get(f"/v1/leads/{lead_id}", headers=sales1).json()
    assert lead["stage"] == "contacted" and lead["last_contacted_at"]

    # new quote version by sales with 4-star -> 3-star change
    nq = client.post(f"/v1/leads/{lead_id}/quotes", json={"selection": {**ENQ["selection"], "hotel_class": 3}}, headers=sales1)
    assert nq.status_code == 201 and nq.json()["version"] == 2
    sent = client.post(f"/v1/quotes/{nq.json()['id']}/send?token={nq.json()['share_token']}", headers=sales1).json()
    assert sent["whatsapp_url"].startswith("https://wa.me/919876543210")
    assert client.get(f"/v1/leads/{lead_id}", headers=sales1).json()["stage"] == "quote_sent"
    assert client.get("/v1/leads/export", headers=sales1).status_code == 403
    assert client.get("/v1/leads/export", headers=admin).status_code == 200
    assert client.get("/v1/dashboard/summary", headers=admin).json()["new_today"] >= 2


def test_honeypot_and_validation(client):
    r = client.post("/public/enquiries", json={**ENQ, "website": "spam"})
    assert r.status_code == 201 and r.json()["lead_code"] == "APX-0000-0000"
    assert client.post("/public/enquiries", json={**ENQ, "phone": "12"}).status_code == 422


def test_package_editor_roundtrip_and_publish_rules(client):
    editor = login(client, "editor@test.in")
    full = client.get("/v1/packages/1", headers=editor).json()
    body = {k: v for k, v in full.items() if k not in ("id", "uuid", "status", "destination_name", "destination_slug", "is_international", "route", "policies")}
    body["title"] = "Grand Europe — London to Rome (2027)"
    body["options"].append({"key": "bad", "label": "x", "group_key": "paris-day6", "default_selected": True})
    assert client.put("/v1/packages/1", json=body, headers=editor).status_code == 422  # two defaults in group
    body["options"].pop()
    r = client.put("/v1/packages/1", json=body, headers=editor)
    assert r.status_code == 200 and r.json()["title"].endswith("(2027)")
    new = client.post("/v1/packages", json={"destination_id": 1, "title": "Empty draft", "nights": 3, "days": 4}, headers=editor).json()
    assert client.post(f"/v1/packages/{new['id']}/status?status=published", headers=editor).status_code == 422
    dup = client.post("/v1/packages/1/duplicate", headers=editor)
    assert dup.status_code == 201 and dup.json()["status"] == "draft" and len(dup.json()["stops"]) == 9


def test_site_sections_editing(client):
    editor = login(client, "editor@test.in")
    pages = client.get("/v1/site/pages", headers=editor).json()
    home = next(p for p in pages if p["slug"] == "home")
    secs = [dict(type=s["type"], label=s["label"], props=s["props"], is_visible=s["type"] != "why_us") for s in home["sections"]]
    secs.reverse()
    r = client.put(f"/v1/site/pages/{home['id']}/sections", json={"sections": secs}, headers=editor)
    assert r.status_code == 200
    public = client.get("/public/pages/home").json()
    assert public["sections"][0]["type"] == "cta"
    assert all(s["type"] != "why_us" for s in public["sections"])
    assert client.put(f"/v1/site/pages/{home['id']}/sections", json={"sections": [{"type": "nope"}]}, headers=editor).status_code == 422


def test_browser_pdf_mode_links(client):
    """PDF_MODE=browser (default): every 'Download PDF' link goes to the website print page."""
    assert settings.PDF_MODE == "browser"
    out = client.post("/public/enquiries", json={**ENQ, "phone": "+91 99887 66554"}).json()
    token = out["quote_token"]
    print_link = f"{settings.WEB_URL}/print/quote/{token}?print=1"
    assert out["pdf_url"] == print_link
    r = client.get(f"/public/quotes/{token}/pdf", follow_redirects=False)  # old/emailed API links still work
    assert r.status_code == 302 and r.headers["location"] == print_link
    admin = login(client, settings.SUPERADMIN_EMAIL, settings.SUPERADMIN_PASSWORD)
    lead = client.get(f"/v1/leads?q={out['lead_code']}", headers=admin).json()["items"][0]
    quote = client.post(f"/v1/leads/{lead['id']}/quotes", json={"selection": ENQ["selection"]}, headers=admin).json()
    pdf = client.post(f"/v1/quotes/{quote['id']}/pdf?token={quote['share_token']}", headers=admin).json()
    assert pdf["pdf_url"] == f"{settings.WEB_URL}/print/quote/{quote['share_token']}?print=1"


def test_url_settings_ignore_trailing_slash():
    from app.core.config import Settings
    s = Settings(WEB_URL="https://site.app/", ERP_URL="https://erp.app/", API_PUBLIC_URL="https://api.app/",
                 CORS_ORIGINS="https://site.app/, https://erp.app")
    assert (s.WEB_URL, s.ERP_URL, s.API_PUBLIC_URL) == ("https://site.app", "https://erp.app", "https://api.app")
    assert s.cors_origins == ["https://site.app", "https://erp.app"]
