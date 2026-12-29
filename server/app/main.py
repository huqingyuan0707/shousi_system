"""FastAPI 应用入口。

启动（在 server 目录下）：
    .venv/Scripts/python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
"""
from __future__ import annotations

import json
import logging
import os
import time
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from . import cache, config, jobs
from .db import init_engine, session_factory
from .errors import AppError
from .routers import addresses, admin, auth, coupons, favorites, meta, orders, pay, profile, uploads
from .seed import seed_all
from .settings import cors_origins, upload_dir

log = logging.getLogger("shousi")


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        payload = {
            "time": self.formatTime(record, "%Y-%m-%dT%H:%M:%S"),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        request_id = getattr(record, "request_id", None)
        if request_id:
            payload["requestId"] = request_id
        return json.dumps(payload, ensure_ascii=False)


def _setup_logging() -> None:
    if log.handlers:
        return
    handler = logging.StreamHandler()
    handler.setFormatter(JsonFormatter())
    logging.basicConfig(level=logging.INFO, handlers=[handler])


def _setup_tracing(app: FastAPI) -> None:
    try:
        from opentelemetry import trace
        from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor
        from opentelemetry.sdk.trace import TracerProvider
        from opentelemetry.sdk.trace.export import BatchSpanProcessor, ConsoleSpanExporter

        current = trace.get_tracer_provider()
        if not isinstance(current, TracerProvider):
            provider = TracerProvider()
            if os.environ.get("SHOUSI_OTEL_CONSOLE") == "1" and not getattr(app.state, "testing", False):
                provider.add_span_processor(BatchSpanProcessor(ConsoleSpanExporter()))
            trace.set_tracer_provider(provider)
        FastAPIInstrumentor.instrument_app(app)
    except Exception:
        log.info("OpenTelemetry 未启用")


@asynccontextmanager
async def lifespan(app: FastAPI):
    _setup_logging()
    if not getattr(app.state, "testing", False):
        jobs.start()
    yield
    jobs.stop()


def create_app(db_path=None, database_url: str | None = None, testing: bool = False) -> FastAPI:
    from .settings import database_url as default_url

    url = database_url
    if not url and db_path:
        from pathlib import Path

        p = Path(db_path)
        if p.suffix == ".json":
            p = p.with_suffix(".db")
        url = "sqlite:///" + p.resolve().as_posix()
    url = url or default_url()

    engine = init_engine(url)
    factory = session_factory()
    db = factory()
    try:
        seed_all(db)
    finally:
        db.close()

    app = FastAPI(
        title="鮨 · 松本 寿司点单 API",
        version="3.0.0",
        description="生产级寿司点单接口",
        lifespan=lifespan,
    )
    app.state.engine = engine
    app.state.session_factory = factory
    app.state.testing = testing
    app.state.auth_optional = False
    app.state.db = _LegacyDbAdapter(factory)
    _setup_tracing(app)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=cors_origins() or ["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def request_context(request: Request, call_next):
        request_id = request.headers.get("X-Request-Id") or uuid.uuid4().hex[:16]
        request.state.request_id = request_id
        ip = request.client.host if request.client else "unknown"
        if (
            not getattr(request.app.state, "testing", False)
            and not request.url.path.startswith("/api/health")
            and not request.url.path.startswith("/api/ready")
        ):
            n = cache.incr("rl:" + ip, 60)
            if n > 300:
                return JSONResponse(status_code=429, content={"detail": "请求过于频繁，请稍后重试", "code": "RATE_LIMITED"})
        started = time.time()
        response = await call_next(request)
        response.headers["X-Request-Id"] = request_id
        log.info(
            "%s %s %s %.0fms",
            request.method,
            request.url.path,
            response.status_code,
            (time.time() - started) * 1000,
            extra={"request_id": request_id},
        )
        return response

    @app.exception_handler(AppError)
    async def _app_error_handler(request: Request, exc: AppError):
        return JSONResponse(
            status_code=exc.status_code,
            content={"detail": exc.message, "code": exc.code, "requestId": getattr(request.state, "request_id", None)},
        )

    app.include_router(auth.router)
    app.include_router(meta.router)
    app.include_router(addresses.router)
    app.include_router(coupons.router)
    app.include_router(favorites.router)
    app.include_router(profile.router)
    app.include_router(orders.router)
    app.include_router(admin.router)
    app.include_router(uploads.router)
    app.include_router(pay.router)

    uploads_dir = upload_dir()
    app.mount("/uploads", StaticFiles(directory=str(uploads_dir)), name="uploads")

    if config.ASSET_DIR.is_dir():
        app.mount("/assets", StaticFiles(directory=str(config.ASSET_DIR)), name="assets")

    return app


class _LegacyDbAdapter:
    """给仍按 db.transaction() 写超时字段的旧测试提供过渡；新测试请改用 SQL。"""

    def __init__(self, factory):
        self._factory = factory

    def transaction(self):
        return _LegacyTx(self._factory)


class _LegacyTx:
    def __init__(self, factory):
        self._factory = factory
        self._db = None
        self._data = None

    def __enter__(self):
        from .models import Order
        from .schema import order_to_dict

        self._db = self._factory()
        orders = []
        for row in self._db.query(Order).all():
            payload = order_to_dict(row)
            payload["status"] = row.status
            payload["payDeadline"] = row.pay_deadline
            orders.append(payload)
        self._data = {"orders": orders}
        return self._data

    def __exit__(self, exc_type, exc, tb):
        from .models import Order
        from .schema import apply_order_fields

        if exc_type is None and self._data is not None:
            for payload in self._data.get("orders") or []:
                row = self._db.get(Order, payload.get("orderNo"))
                if not row:
                    continue
                if "payDeadline" in payload:
                    row.pay_deadline = int(payload.get("payDeadline") or 0)
                    payload["payDeadline"] = row.pay_deadline
                    apply_order_fields(row, payload)
            self._db.commit()
        else:
            self._db.rollback()
        self._db.close()
        return False


app = create_app()
