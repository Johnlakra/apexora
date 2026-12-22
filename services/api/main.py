import asyncio
import contextlib
import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from app.api.router import mount
from app.core.body_limit import BodyLimitMiddleware, MediaHeadersMiddleware
from app.core.config import settings
from app.core.ratelimit import limiter
from app.pdf import renderer

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("apexora")
PURGE_EVERY_SECONDS = 3600


def _purge_idempotency() -> None:
    from app.core.idempotency import purge_expired
    from app.db.session import SessionLocal
    try:
        with SessionLocal() as db:
            n = purge_expired(db)
        if n:
            log.info("purged %s expired idempotency records", n)
    except Exception as e:  # noqa: BLE001 - DB may be waking up (Neon); retried next hour
        log.warning("idempotency purge skipped: %s", e)


async def _purge_loop() -> None:
    while True:
        await asyncio.to_thread(_purge_idempotency)
        await asyncio.sleep(PURGE_EVERY_SECONDS)


@asynccontextmanager
async def lifespan(app: FastAPI):
    Path(settings.MEDIA_ROOT).mkdir(parents=True, exist_ok=True)
    purge = asyncio.create_task(_purge_loop())  # runs once at startup, then hourly
    yield
    purge.cancel()
    with contextlib.suppress(asyncio.CancelledError):
        await purge
    await renderer.shutdown()


app = FastAPI(title=settings.APP_NAME, version="0.1.0", lifespan=lifespan,
              docs_url="/docs" if not settings.is_prod else None, redoc_url=None)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
app.add_middleware(GZipMiddleware, minimum_size=1000)
app.add_middleware(BodyLimitMiddleware)
app.add_middleware(MediaHeadersMiddleware, prefix=settings.MEDIA_URL)
app.add_middleware(
    CORSMiddleware, allow_origins=settings.cors_origins, allow_credentials=True,
    allow_methods=["*"], allow_headers=["*"],
)


@app.exception_handler(Exception)
async def unhandled(request: Request, exc: Exception):
    logging.getLogger("apexora").exception("Unhandled error on %s", request.url.path)
    return JSONResponse({"detail": "Something went wrong. Please try again."}, status_code=500)


@app.get("/health", tags=["Health"])
def health():
    return {"status": "ok"}


mount(app)
Path(settings.MEDIA_ROOT).mkdir(parents=True, exist_ok=True)
app.mount(settings.MEDIA_URL, StaticFiles(directory=settings.MEDIA_ROOT), name="media")
