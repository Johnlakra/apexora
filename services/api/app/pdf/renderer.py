"""Itinerary PDF = the website's /print/quote/{token} page printed by headless Chromium.

One shared browser, one page at a time (Render free tier has 512 MB). The print page sets
window.__PRINT_READY__ = true once fonts, images and the map have finished loading.

All Playwright work runs on a dedicated daemon thread that owns its own event loop. On Windows
uvicorn (--reload) serves requests on a SelectorEventLoop, which cannot spawn subprocesses, so
Playwright could not launch Chromium from the request loop. The worker loop is a ProactorEventLoop
on Windows and a normal event loop elsewhere; it is used on every platform for identical behaviour.
Request handlers submit coroutines with run_coroutine_threadsafe and await the wrapped future, so
the request loop is never blocked.
"""
import asyncio
import logging
import re
import sys
import threading
from pathlib import Path
from typing import Any, Coroutine, TypeVar

from app.core.config import settings

log = logging.getLogger("apexora.pdf")
T = TypeVar("T")

_THREAD_JOIN_TIMEOUT_S = 10

# Worker-thread state (guarded by _start_lock for start/stop).
_start_lock = threading.Lock()
_loop: asyncio.AbstractEventLoop | None = None
_thread: threading.Thread | None = None

# Owned by the worker loop only: never touched from any other thread.
_render_lock: asyncio.Lock | None = None
_browser = None
_pw = None


def _new_worker_loop() -> asyncio.AbstractEventLoop:
    if sys.platform == "win32":
        return asyncio.ProactorEventLoop()
    return asyncio.new_event_loop()


def _run_loop(loop: asyncio.AbstractEventLoop) -> None:
    asyncio.set_event_loop(loop)
    try:
        loop.run_forever()
    finally:
        loop.close()


def _ensure_worker() -> asyncio.AbstractEventLoop:
    global _loop, _thread
    with _start_lock:
        if _loop is None or _thread is None or not _thread.is_alive():
            loop = _new_worker_loop()
            thread = threading.Thread(target=_run_loop, args=(loop,), name="pdf-renderer", daemon=True)
            thread.start()
            _loop, _thread = loop, thread
        return _loop


async def _submit(coro: Coroutine[Any, Any, T]) -> T:
    loop = _ensure_worker()
    fut = asyncio.run_coroutine_threadsafe(coro, loop)
    return await asyncio.wrap_future(fut)


# ---------- coroutines below run on the worker loop only ----------

def _get_render_lock() -> asyncio.Lock:
    global _render_lock
    if _render_lock is None:
        _render_lock = asyncio.Lock()
    return _render_lock


async def _get_browser():
    global _browser, _pw
    if _browser is None or not _browser.is_connected():
        from playwright.async_api import async_playwright

        if _pw is None:
            _pw = await async_playwright().start()
        _browser = await _pw.chromium.launch(executable_path=settings.PDF_CHROME_PATH or None,
                                             args=["--no-sandbox", "--disable-dev-shm-usage"])
    return _browser


async def _close_browser() -> None:
    global _browser, _pw, _render_lock
    try:
        if _browser:
            await _browser.close()
    except Exception:  # noqa: BLE001
        log.exception("error closing PDF browser")
    try:
        if _pw:
            await _pw.stop()
    except Exception:  # noqa: BLE001
        log.exception("error stopping Playwright")
    _browser = _pw = None
    _render_lock = None


FOOTER = """
<div style="width:100%;font-family:Lato,Arial,sans-serif;font-size:8px;letter-spacing:2px;color:#8a7650;
padding:0 14mm;display:flex;justify-content:space-between;text-transform:uppercase">
<span>Apexora Holidays</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>"""


async def _render(url: str, path: Path) -> None:
    async with _get_render_lock():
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


# ---------- public API (called from the request loop) ----------

def _safe(name: str) -> str:
    return re.sub(r"[^A-Za-z0-9_.-]+", "-", name).strip("-")[:120]


async def render_quote_pdf(token: str, file_stem: str) -> str:
    """Returns the public URL of the generated PDF."""
    out_dir = Path(settings.MEDIA_ROOT) / "pdfs"
    out_dir.mkdir(parents=True, exist_ok=True)
    filename = f"{_safe(file_stem)}.pdf"
    path = out_dir / filename
    url = f"{settings.WEB_URL}/print/quote/{token}?render=server"  # no on-screen toolbar
    await _submit(_render(url, path))
    return f"{settings.API_PUBLIC_URL}{settings.MEDIA_URL}/pdfs/{filename}"


async def shutdown() -> None:
    """Close the browser on the worker loop, then stop the loop and join the thread."""
    global _loop, _thread
    with _start_lock:
        loop, thread = _loop, _thread
        _loop = _thread = None
    if loop is None or thread is None or not thread.is_alive():
        return
    try:
        fut = asyncio.run_coroutine_threadsafe(_close_browser(), loop)
        await asyncio.wrap_future(fut)
    finally:
        loop.call_soon_threadsafe(loop.stop)
        await asyncio.to_thread(thread.join, _THREAD_JOIN_TIMEOUT_S)
