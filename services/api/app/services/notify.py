"""Outbound side effects: email + website revalidation. Run from BackgroundTasks; never raise."""
import logging
import smtplib
import threading
from datetime import datetime, timezone
from email.message import EmailMessage

import httpx

from app.core.config import settings

log = logging.getLogger("apexora.notify")

# Result of the most recent website refresh in this process, shown in GET /v1/site/health.
_last_revalidate: dict = {"at": None, "ok": None, "status": None, "error": None, "tags": []}
_lock = threading.Lock()


def last_revalidate() -> dict:
    with _lock:
        return dict(_last_revalidate)


def _record(tags: list[str], ok: bool, status: int | None, error: str | None) -> None:
    with _lock:
        _last_revalidate.update(at=datetime.now(timezone.utc).isoformat(), ok=ok, status=status, error=error, tags=tags)


def send_email(to: str, subject: str, html: str, text: str | None = None) -> None:
    if not to:
        return
    msg = EmailMessage()
    msg["From"] = settings.MAIL_FROM
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(text or "Please view this email in an HTML-capable client.")
    msg.add_alternative(html, subtype="html")
    try:
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as s:
            if settings.SMTP_TLS:
                s.starttls()
            if settings.SMTP_USER:
                s.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            s.send_message(msg)
    except Exception as e:  # noqa: BLE001
        log.warning("email to %s failed: %s", to, e)


def revalidate(tags: list[str]) -> None:
    """Ask the website to drop cached pages for these tags. A wrong REVALIDATE_SECRET returns 401 without raising,
    so the status code is checked explicitly (it used to be ignored, hiding why edits did not show up)."""
    tags = list(dict.fromkeys(tags))
    try:
        res = httpx.post(
            f"{settings.WEB_URL}/api/revalidate",
            json={"tags": tags},
            headers={"x-revalidate-secret": settings.REVALIDATE_SECRET},
            timeout=10,
        )
    except Exception as e:  # noqa: BLE001
        log.warning("revalidate %s failed: %s", tags, e)
        _record(tags, False, None, str(e)[:300])
        return
    if res.status_code >= 400:
        log.warning("revalidate %s rejected by website: HTTP %s", tags, res.status_code)
        hint = "REVALIDATE_SECRET differs between API and website" if res.status_code == 401 else f"HTTP {res.status_code}"
        _record(tags, False, res.status_code, hint)
        return
    _record(tags, True, res.status_code, None)
