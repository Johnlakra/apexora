"""Password hashing, access JWTs and rotating refresh tokens.

Improvements over DOJ-BE: refresh tokens are opaque, stored hashed, rotated on every use;
re-use of a rotated token revokes the whole session family; disabled users are rejected.
"""
import hashlib
import secrets
import uuid
from datetime import datetime, timedelta, timezone

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError
from fastapi import HTTPException, Response, status
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import RefreshToken, User

_ph = PasswordHasher()
ALGORITHM = "HS256"


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def hash_password(password: str) -> str:
    return _ph.hash(password)


def verify_password(password: str, hashed: str) -> bool:
    try:
        return _ph.verify(hashed, password)
    except (VerifyMismatchError, InvalidHashError):
        return False


def sha256(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def new_token(nbytes: int = 32) -> str:
    return secrets.token_urlsafe(nbytes)


# ---------- access tokens ----------
def create_access_token(user: User) -> str:
    now = utcnow()
    payload = {
        "sub": str(user.id),
        "jti": uuid.uuid4().hex,
        "pv": user.perm_version,
        "type": "access",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=settings.ACCESS_TOKEN_MINUTES)).timestamp()),
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=ALGORITHM)


def decode_access_token(token: str) -> dict:
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Access token expired")
    except jwt.PyJWTError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid access token")
    if payload.get("type") != "access":
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Wrong token type")
    return payload


# ---------- package preview tokens ----------
# Signed with the same key as access tokens but carry a distinct `type` AND an `aud` claim:
# decode_access_token() rejects them (wrong type; PyJWT also refuses an unexpected audience), and
# decode_preview_token() rejects access tokens (wrong type, missing audience).
PREVIEW_PURPOSE = "pkg_preview"
PREVIEW_AUDIENCE = "apexora:pkg_preview"
PREVIEW_TOKEN_MINUTES = 30


def create_preview_token(package_id: int, *, minutes: int = PREVIEW_TOKEN_MINUTES) -> tuple[str, datetime]:
    now = utcnow()
    expires_at = now + timedelta(minutes=minutes)
    payload = {
        "pkg": package_id,
        "type": PREVIEW_PURPOSE,
        "aud": PREVIEW_AUDIENCE,
        "iat": int(now.timestamp()),
        "exp": int(expires_at.timestamp()),
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=ALGORITHM), expires_at.replace(microsecond=0)


def decode_preview_token(token: str) -> int | None:
    """Package id for a valid, unexpired preview token; None for anything else (caller answers 404)."""
    try:
        payload = jwt.decode(
            token, settings.SECRET_KEY, algorithms=[ALGORITHM], audience=PREVIEW_AUDIENCE,
            options={"require": ["exp", "aud", "pkg", "type"]},
        )
    except jwt.PyJWTError:
        return None
    pkg = payload.get("pkg")
    if payload.get("type") != PREVIEW_PURPOSE or not isinstance(pkg, int) or isinstance(pkg, bool):
        return None
    return pkg


# ---------- refresh tokens ----------
def issue_refresh_token(
    db: Session, user: User, *, remember: bool, family_id: str | None = None,
    user_agent: str | None = None, ip: str | None = None,
) -> tuple[str, RefreshToken]:
    raw = new_token(48)
    days = settings.REFRESH_TOKEN_REMEMBER_DAYS if remember else settings.REFRESH_TOKEN_DAYS
    row = RefreshToken(
        user_id=user.id,
        token_hash=sha256(raw),
        family_id=family_id or str(uuid.uuid4()),
        remember=remember,
        expires_at=utcnow() + timedelta(days=days),
        user_agent=(user_agent or "")[:300],
        ip=ip,
        created_at=utcnow(),
    )
    db.add(row)
    db.flush()
    return raw, row


def revoke_family(db: Session, family_id: str) -> None:
    db.execute(
        update(RefreshToken)
        .where(RefreshToken.family_id == family_id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=utcnow())
    )


def revoke_all_for_user(db: Session, user_id: int) -> None:
    db.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user_id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=utcnow())
    )


def rotate_refresh_token(db: Session, raw: str, *, user_agent: str | None, ip: str | None) -> tuple[User, str, RefreshToken]:
    row = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == sha256(raw)))
    if row is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid session")
    if row.revoked_at is not None:
        # Re-use of an already rotated/revoked token: assume theft, kill the family.
        revoke_family(db, row.family_id)
        db.commit()
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session revoked")
    if row.expires_at < utcnow():
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session expired")
    user = db.get(User, row.user_id)
    if user is None or not user.is_active:
        revoke_family(db, row.family_id)
        db.commit()
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Account disabled")
    new_raw, new_row = issue_refresh_token(
        db, user, remember=row.remember, family_id=row.family_id, user_agent=user_agent, ip=ip
    )
    row.revoked_at = utcnow()
    row.replaced_by_id = new_row.id
    return user, new_raw, new_row


def set_refresh_cookie(response: Response, raw: str, row: RefreshToken) -> None:
    max_age = int((row.expires_at - utcnow()).total_seconds()) if row.remember else None
    response.set_cookie(
        key=settings.REFRESH_COOKIE_NAME,
        value=raw,
        max_age=max_age,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        path="/",
    )


def clear_refresh_cookie(response: Response) -> None:
    response.delete_cookie(settings.REFRESH_COOKIE_NAME, path="/")
