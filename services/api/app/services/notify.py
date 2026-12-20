"""Outbound side effects: email + website revalidation. Run from BackgroundTasks; never raise."""
import logging
import smtplib
from email.message import EmailMessage

import httpx

from app.core.config import settings

log = logging.getLogger("apexora.notify")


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
    try:
        httpx.post(
            f"{settings.WEB_URL}/api/revalidate",
            json={"tags": tags},
            headers={"x-revalidate-secret": settings.REVALIDATE_SECRET},
            timeout=10,
        )
    except Exception as e:  # noqa: BLE001
        log.warning("revalidate %s failed: %s", tags, e)
