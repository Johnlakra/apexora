"""python -m seeds.run [--with-samples]   — idempotent seed."""
import sys

from sqlalchemy import select

from app.core.config import settings
from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models import (
    Destination, Module, Package, Page, PageSection, PolicySet, PolicySetItem, PolicyTemplate, Region, Role,
    RolePermission, Testimonial, User,
)
from app.schemas.catalogue import PackageIn
from app.services.catalogue import save_package
from seeds import base, packages


def seed_platform(db) -> None:
    for i, (key, name, group, scope) in enumerate(base.MODULES):
        m = db.scalar(select(Module).where(Module.key == key))
        if m is None:
            db.add(Module(key=key, name=name, group=group, sort_order=i, supports_scope=scope))
        else:
            m.name, m.group, m.sort_order, m.supports_scope = name, group, i, scope
    db.flush()
    modules = {m.key: m for m in db.scalars(select(Module))}
    for name, spec in base.ROLES.items():
        role = db.scalar(select(Role).where(Role.name == name))
        if role is None:
            role = Role(name=name, is_system=True)
            db.add(role)
        role.description = spec.get("_description")
        role.is_superuser = bool(spec.get("_superuser"))
        db.flush()
        existing = {rp.module_id for rp in role.permissions}
        customised = bool(existing)  # keep customisations made in the ERP; only add rows for new modules
        for mkey, val in spec.items():
            if mkey.startswith("_"):
                continue
            if customised and (mkey not in base.ADDED_MODULES or modules[mkey].id in existing):
                continue
            letters, scope = val
            acts = {base.LETTERS[x] for x in letters.split()}
            role.permissions.append(RolePermission(module_id=modules[mkey].id, scope=scope,
                                                   **{f"can_{a}": a in acts for a in base.LETTERS.values()}))
    db.flush()
    admin = db.scalar(select(User).where(User.email == settings.SUPERADMIN_EMAIL.lower()))
    if admin is None:
        admin = User(name=settings.SUPERADMIN_NAME, email=settings.SUPERADMIN_EMAIL.lower(),
                     password_hash=hash_password(settings.SUPERADMIN_PASSWORD), is_active=True)
        admin.roles = [db.scalar(select(Role).where(Role.name == "Super Admin"))]
        db.add(admin)
        print(f"Created super admin {admin.email} — change the password after first login.")


def seed_catalogue_base(db) -> None:
    for key, name, order in base.REGIONS:
        if db.scalar(select(Region).where(Region.key == key)) is None:
            db.add(Region(key=key, name=name, sort_order=order))
    db.flush()
    regions = {r.key: r for r in db.scalars(select(Region))}
    for i, (name, slug, region, country, tagline, lat, lng, zoom, months, img) in enumerate(base.DESTINATIONS):
        if db.scalar(select(Destination).where(Destination.slug == slug)) is None:
            db.add(Destination(region_id=regions[region].id, name=name, slug=slug, country=country, tagline=tagline,
                               lat=lat, lng=lng, zoom=zoom, best_months=months, is_international=region == "international",
                               hero_url=f"/img/dest-{img}-1000.webp", card_url=f"/img/dest-{img}-600.webp",
                               is_published=True, sort_order=i))
    for key, kind, title, body, rows, bullets in base.POLICY_TEMPLATES:
        if db.scalar(select(PolicyTemplate).where(PolicyTemplate.name == key)) is None:
            db.add(PolicyTemplate(name=key, kind=kind, title=title, body=body, rows=rows, bullets=bullets))
    db.flush()
    templates = {t.name: t for t in db.scalars(select(PolicyTemplate))}
    for set_name, keys in base.POLICY_SETS.items():
        if db.scalar(select(PolicySet).where(PolicySet.name == set_name)) is None:
            ps = PolicySet(name=set_name)
            ps.items = [PolicySetItem(policy_template_id=templates[k].id, sort_order=i) for i, k in enumerate(keys)]
            db.add(ps)
    for slug, title, sections in (("home", "Home", base.HOME_SECTIONS), ("char-dham-2027", "Char Dham Yatra 2027", base.CHARDHAM_SECTIONS)):
        if db.scalar(select(Page).where(Page.slug == slug)) is None:
            pg = Page(slug=slug, title=title)
            pg.sections = [PageSection(type=t, label=label, props=props, sort_order=i) for i, (t, label, props) in enumerate(sections)]
            db.add(pg)


def seed_samples(db) -> None:
    dests = {d.slug: d for d in db.scalars(select(Destination))}
    sets = {s.name: s for s in db.scalars(select(PolicySet))}
    for spec in packages.ALL:
        if db.scalar(select(Package).where(Package.slug == spec["slug"])):
            continue
        stops = [dict(order=o, city=c, country=co, lat=la, lng=ln, nights=n, image_url=img) for o, c, co, la, ln, n, img in spec["stops"]]
        day_images = spec.get("day_images", {})
        days = [dict(day_number=d, stop_order=s, title=t, description=desc, meal_b=m[0], meal_l=m[1], meal_d=m[2], meal_note=note,
                     image_url=day_images.get(d))
                for d, s, t, desc, m, note in spec["days_"]]
        hotels = [dict(stop_order=i + 1, hotel_class=cls, name=name, room_type=spec["hotel_room"], board=spec["board"])
                  for cls, names in spec["hotels"].items() for i, name in enumerate(names)]
        prices = [dict(hotel_class=c, market_price_paise=m * 100, selling_price_paise=s * 100, child_with_bed_paise=cb * 100,
                       child_without_bed_paise=cn * 100, infant_paise=inf * 100, single_supplement_paise=ss * 100)
                  for c, m, s, cb, cn, inf, ss in spec["prices"]]
        scalars = {k: v for k, v in spec.items() if k not in ("destination", "policy_set", "stops", "days_", "hotels", "hotel_room",
                                                              "board", "inclusions", "exclusions", "options", "prices", "day_images")}
        data = PackageIn(
            **scalars, destination_id=dests[spec["destination"]].id, policy_set_id=sets[spec["policy_set"]].id,
            stops=stops, itinerary=days, hotels=hotels, prices=prices, options=spec["options"],
            inclusions=[dict(stop_order=s, text=t, sort_order=i) for i, (s, t) in enumerate(spec["inclusions"])],
            exclusions=[dict(text=t, sort_order=i) for i, t in enumerate(spec["exclusions"])],
        )
        pkg = save_package(db, data, pkg=None, user_id=None)
        pkg.status = "published"
    if not db.scalar(select(Testimonial.id).limit(1)):
        db.add(Testimonial(name="Sample traveller", city="Jalandhar", trip="Vietnam Grand Discovery",
                           quote="Replace this with a real review from your first travellers.", rating=5, is_published=False))


def main() -> None:
    with SessionLocal() as db:
        seed_platform(db)
        seed_catalogue_base(db)
        db.flush()
        if "--with-samples" in sys.argv:
            seed_samples(db)
        db.commit()
    print("Seed complete.")


if __name__ == "__main__":
    main()
