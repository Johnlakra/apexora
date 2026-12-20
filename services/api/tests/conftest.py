import os

os.environ.setdefault("DATABASE_URL", "postgresql+psycopg://postgres:postgres@localhost:5432/apexora_test")
os.environ["ENQUIRY_RATE_LIMIT"] = "1000/minute"
os.environ["LOGIN_RATE_LIMIT"] = "1000/minute"
os.environ["SMTP_HOST"] = "invalid.localhost"
os.environ["WEB_URL"] = "http://invalid.localhost"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import select  # noqa: E402

from app.core.security import hash_password  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.session import SessionLocal, engine  # noqa: E402
from app.models import Role, User  # noqa: E402
from main import app  # noqa: E402
from seeds.run import seed_catalogue_base, seed_platform, seed_samples  # noqa: E402

PASSWORD = "Passw0rd!x"


@pytest.fixture(scope="session", autouse=True)
def database():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        seed_platform(db)
        seed_catalogue_base(db)
        db.flush()
        seed_samples(db)
        roles = {r.name: r for r in db.scalars(select(Role))}
        for email, role in [("sales1@test.in", "Sales Executive"), ("sales2@test.in", "Sales Executive"),
                            ("editor@test.in", "Content Editor"), ("boss@test.in", "Admin")]:
            u = User(name=email.split("@")[0], email=email, password_hash=hash_password(PASSWORD), is_active=True)
            u.roles = [roles[role]]
            db.add(u)
        db.commit()
    yield


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


def login(client, email, password=PASSWORD):
    r = client.post("/v1/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def user_id(email):
    with SessionLocal() as db:
        return db.scalar(select(User.id).where(User.email == email))
