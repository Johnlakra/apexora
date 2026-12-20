from datetime import timedelta

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.audit import audit
from app.core.config import settings
from app.core.permissions import Principal, build_permission_set, get_principal
from app.core.ratelimit import limiter
from app.core.security import (
    clear_refresh_cookie, create_access_token, hash_password, issue_refresh_token, new_token, revoke_all_for_user,
    revoke_family, rotate_refresh_token, set_refresh_cookie, sha256, utcnow, verify_password,
)
from app.db.session import get_db
from app.models import PasswordReset, RefreshToken, User
from app.schemas.auth import ChangePasswordIn, ForgotIn, LoginIn, ResetIn, SessionOut
from app.schemas.common import Message
from app.services.notify import send_email

router = APIRouter(prefix="/auth", tags=["Auth"])


def session_payload(user: User) -> dict:
    ps = build_permission_set(user)
    return {
        "access_token": create_access_token(user),
        "expires_in": settings.ACCESS_TOKEN_MINUTES * 60,
        "user": user,
        "permissions": ps.compact(),
        "scopes": {m: ps.scope(m) for m in ps.actions},
        "superuser": ps.superuser,
        "perm_version": user.perm_version,
    }


@router.post("/login", response_model=SessionOut)
@limiter.limit(settings.LOGIN_RATE_LIMIT)
def login(request: Request, response: Response, body: LoginIn, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    if user is None or not verify_password(body.password, user.password_hash):
        raise HTTPException(401, "Incorrect email or password")
    if not user.is_active:
        raise HTTPException(403, "Your account is disabled. Contact an administrator.")
    raw, row = issue_refresh_token(db, user, remember=body.remember,
                                   user_agent=request.headers.get("user-agent"), ip=request.client.host if request.client else None)
    user.last_login_at = utcnow()
    audit(db, actor_id=user.id, module="auth", entity="app_user", entity_id=user.id, action="login",
          ip=request.client.host if request.client else None)
    db.commit()
    set_refresh_cookie(response, raw, row)
    return session_payload(user)


@router.post("/refresh", response_model=SessionOut)
def refresh(request: Request, response: Response, db: Session = Depends(get_db)):
    raw = request.cookies.get(settings.REFRESH_COOKIE_NAME)
    if not raw:
        raise HTTPException(401, "No session")
    try:
        user, new_raw, new_row = rotate_refresh_token(
            db, raw, user_agent=request.headers.get("user-agent"), ip=request.client.host if request.client else None)
    except HTTPException:
        clear_refresh_cookie(response)
        raise
    db.commit()
    set_refresh_cookie(response, new_raw, new_row)
    return session_payload(user)


@router.post("/logout", response_model=Message)
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    raw = request.cookies.get(settings.REFRESH_COOKIE_NAME)
    if raw:
        row = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == sha256(raw)))
        if row:
            revoke_family(db, row.family_id)
            db.commit()
    clear_refresh_cookie(response)
    return {"detail": "Logged out"}


@router.get("/me", response_model=SessionOut)
def me(p: Principal = Depends(get_principal)):
    return session_payload(p.user)


@router.post("/change-password", response_model=Message)
def change_password(body: ChangePasswordIn, db: Session = Depends(get_db), p: Principal = Depends(get_principal)):
    user = db.get(User, p.id)
    if not verify_password(body.current_password, user.password_hash):
        raise HTTPException(400, "Current password is incorrect")
    user.password_hash = hash_password(body.new_password)
    revoke_all_for_user(db, user.id)
    audit(db, actor_id=user.id, module="auth", entity="app_user", entity_id=user.id, action="change_password", ip=p.ip)
    db.commit()
    return {"detail": "Password changed. Please sign in again on your other devices."}


@router.post("/forgot-password", response_model=Message)
@limiter.limit("5/minute")
def forgot(request: Request, body: ForgotIn, bg: BackgroundTasks, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    if user and user.is_active:
        token = new_token(32)
        db.add(PasswordReset(user_id=user.id, token_hash=sha256(token), expires_at=utcnow() + timedelta(hours=1)))
        db.commit()
        link = f"{settings.ERP_URL}/reset-password?token={token}"
        bg.add_task(send_email, user.email, "Reset your Apexora ERP password",
                    f"<p>Hi {user.name},</p><p><a href='{link}'>Reset your password</a> (valid for 1 hour).</p>")
    return {"detail": "If that email is registered, a reset link has been sent."}


@router.post("/reset-password", response_model=Message)
def reset(body: ResetIn, db: Session = Depends(get_db)):
    row = db.scalar(select(PasswordReset).where(PasswordReset.token_hash == sha256(body.token)))
    if row is None or row.used_at or row.expires_at < utcnow():
        raise HTTPException(400, "This reset link is invalid or has expired")
    user = db.get(User, row.user_id)
    user.password_hash = hash_password(body.password)
    row.used_at = utcnow()
    revoke_all_for_user(db, user.id)
    db.commit()
    return {"detail": "Password updated. You can sign in now."}
