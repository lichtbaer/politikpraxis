import logging
import time
from collections.abc import AsyncGenerator, Callable
from contextlib import asynccontextmanager
from typing import cast

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from sqlalchemy.exc import DataError
from starlette.responses import Response

from app.config import get_settings
from app.limiter import limiter
from app.observability import configure_logging, configure_sentry
from app.routes import (
    admin,
    analytics,
    auth,
    content,
    game,
    kontakt,
    mods,
    saves,
    stats,
    usertest_feedback,
)

settings = get_settings()
configure_logging(settings)
configure_sentry(settings)
logger = logging.getLogger("bundesrepublik")


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncGenerator[None]:
    logger.info("Bundesrepublik API starting up")
    yield
    logger.info("Bundesrepublik API shutting down")


app = FastAPI(
    title=settings.app_name,
    version="0.6.0",
    docs_url="/api/docs" if settings.debug else None,
    openapi_url="/api/openapi.json" if settings.debug else None,
    redoc_url=None,
    lifespan=lifespan,
)
app.state.limiter = limiter
app.add_exception_handler(
    RateLimitExceeded,
    cast(
        Callable[[Request, Exception], Response],
        _rate_limit_exceeded_handler,
    ),
)


@app.exception_handler(RequestValidationError)
async def validation_error(_request: Request, exc: RequestValidationError) -> Response:
    """Wie der FastAPI-Standard, aber ohne die Eingabe zurückzuspiegeln (die kann
    groß oder, etwa bei NaN, gar nicht als JSON darstellbar sein)."""
    errors = [
        {key: err[key] for key in ("type", "loc", "msg") if key in err}
        for err in exc.errors()
    ]
    return JSONResponse(status_code=422, content={"detail": errors})


@app.exception_handler(DataError)
async def data_error(request: Request, exc: DataError) -> Response:
    """Werte, die Postgres nicht speichern kann (Überlauf, NUL-Zeichen, NaN)."""
    logger.warning("Ungültige Daten: %s %s", request.url.path, type(exc.orig).__name__)
    return JSONResponse(status_code=422, content={"detail": "Ungültige Daten"})


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept", "Accept-Language"],
)


@app.middleware("http")
async def request_logging(request: Request, call_next: Callable) -> Response:
    t0 = time.monotonic()
    response = await call_next(request)
    duration_ms = (time.monotonic() - t0) * 1000
    logger.info(
        "%s %s %d %.0fms",
        request.method,
        request.url.path,
        response.status_code,
        duration_ms,
    )
    return response


@app.middleware("http")
async def security_headers(request: Request, call_next: Callable) -> Response:
    response = await call_next(request)
    if request.url.path.startswith("/api"):
        if settings.effective_cookie_secure:
            response.headers["Strict-Transport-Security"] = (
                "max-age=31536000; includeSubDomains"
            )
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Permissions-Policy"] = (
            "camera=(), microphone=(), geolocation=()"
        )
    return response


app.include_router(auth.router, prefix="/api/auth", tags=["auth"])
app.include_router(saves.router, prefix="/api/saves", tags=["saves"])
app.include_router(game.router, prefix="/api/game", tags=["game"])
app.include_router(content.router, prefix="/api/content", tags=["content"])
app.include_router(analytics.router, prefix="/api/analytics", tags=["analytics"])
app.include_router(mods.router, prefix="/api/mods", tags=["mods"])
app.include_router(admin.router, prefix="/api/admin", tags=["admin"])
app.include_router(kontakt.router, prefix="/api", tags=["kontakt"])
app.include_router(stats.router, prefix="/api/stats", tags=["stats"])
app.include_router(usertest_feedback.router, prefix="/api", tags=["usertest-feedback"])


@app.get("/api/health")
async def health():
    return {"status": "ok", "version": "0.6.0"}
