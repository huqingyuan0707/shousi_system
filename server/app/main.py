"""FastAPI 应用入口。

启动（在 server 目录下）：
    .venv/Scripts/python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000

同一进程同时提供：
    - /api/**  后端接口
    - /**      web/ 下的 Web 前端静态页面（index.html + css + js + assets）
"""
from __future__ import annotations

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from . import config
from .errors import AppError
from .routers import addresses, coupons, favorites, meta, orders, profile
from .store import Database


def create_app(db_path=None) -> FastAPI:
    app = FastAPI(title="鮨 · 松本 寿司点单 API", version="2.0.0", description="寿司点单小程序 / Web 前端对应的后端接口")
    app.state.db = Database(db_path or config.db_path())

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.exception_handler(AppError)
    async def _app_error_handler(_request: Request, exc: AppError):
        return JSONResponse(status_code=exc.status_code, content={"detail": exc.message})

    app.include_router(meta.router)
    app.include_router(addresses.router)
    app.include_router(coupons.router)
    app.include_router(favorites.router)
    app.include_router(profile.router)
    app.include_router(orders.router)

    # 前端静态资源挂在最后，避免覆盖 /api 路由
    if config.WEB_DIR.is_dir():
        app.mount("/", StaticFiles(directory=str(config.WEB_DIR), html=True), name="web")

    return app


app = create_app()