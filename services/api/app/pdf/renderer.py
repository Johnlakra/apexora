"""Itinerary PDF = the website's /print/quote/{token} page printed by headless Chromium.

One shared browser, one page at a time (Render free tier has 512 MB). The print page sets
window.__PRINT_READY__ = true once fonts, images and the map have finished loading.
"""
import asyncio
import logging
import re
from pathlib import Path

from app.core.config import settings

log = logging.getLogger("apexora.pdf")
_lock = asyncio.Lock()
_browser = None
_pw = None


async def _get_browser():
    global _browser, _pw
    if _browser is None or not _browser.is_connected():
        from playwright.async_api import async_playwright

        _pw = await async_playwright().start()
        _browser = await _pw.chromium.launch(executable_path=settings.PDF_CHROME_PATH or None,
                                             args=["--no-sandbox", "--disable-dev-shm-usage"])
    return _browser


async def shutdown() -> None:
    global _browser, _pw
    if _browser:
        await _browser.close()
    if _pw:
        await _pw.stop()
    _browser = _pw = None


def _safe(name: str) -> str:
    return re.sub(r"[^A-Za-z0-9_.-]+", "-", name).strip("-")[:120]


FOOTER = """
<div style="width:100%;font-family:Lato,Arial,sans-serif;font-size:8px;letter-spacing:2px;color:#8a7650;
padding:0 14mm;display:flex;justify-content:space-between;text-transform:uppercase">
<span>Apexora Holidays</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>"""


async def render_quote_pdf(token: str, file_stem: str) -> str:
    """Returns the public URL of the generated PDF."""
    out_dir = Path(settings.MEDIA_ROOT) / "pdfs"
    out_dir.mkdir(parents=True, exist_ok=True)
    filename = f"{_safe(file_stem)}.pdf"
    path = out_dir / filename
    url = f"{settings.WEB_URL}/print/quote/{token}"
    async with _lock:
        browser = await _get_browser()
        page = await browser.new_page(viewport={"width": 1240, "height": 1754}, device_scale_factor=1)
        try:
            await page.goto(url, wait_until="networkidle", timeout=60_000)
            try:
                await page.wait_for_function("window.__PRINT_READY__ === true", timeout=20_000)
            except Exception:  # noqa: BLE001
                log.warning("print page did not signal ready; printing anyway")
            await page.emulate_media(media="print")
            await page.pdf(
                path=str(path), format="A4", print_background=True, prefer_css_page_size=True,
                display_header_footer=True, header_template="<div></div>", footer_template=FOOTER,
                margin={"top": "0", "bottom": "12mm", "left": "0", "right": "0"},
            )
        finally:
            await page.close()
    return f"{settings.API_PUBLIC_URL}{settings.MEDIA_URL}/pdfs/{filename}"
