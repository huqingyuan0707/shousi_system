"""运行期配置：数据库、Redis、JWT、微信与支付。全部可用环境变量覆盖。"""
from __future__ import annotations

import os
from pathlib import Path

SERVER_DIR = Path(__file__).resolve().parent.parent
PROJECT_DIR = SERVER_DIR.parent


def _bool(name: str, default: bool = False) -> bool:
    raw = os.environ.get(name)
    if raw is None:
        return default
    return raw.strip().lower() in ("1", "true", "yes", "on")


def database_url() -> str:
    env = os.environ.get("DATABASE_URL") or os.environ.get("SHOUSI_DATABASE_URL")
    if env:
        return env
    user = os.environ.get("MYSQL_USER") or "shousi"
    password = os.environ.get("MYSQL_PASSWORD") or "shousi"
    host = os.environ.get("MYSQL_HOST") or "127.0.0.1"
    port = os.environ.get("MYSQL_PORT") or "3307"
    name = os.environ.get("MYSQL_DATABASE") or "shousi"
    return f"mysql+pymysql://{user}:{password}@{host}:{port}/{name}?charset=utf8mb4"


def redis_url() -> str:
    return os.environ.get("REDIS_URL") or os.environ.get("SHOUSI_REDIS_URL") or ""


def jwt_secret() -> str:
    return os.environ.get("SHOUSI_JWT_SECRET") or "shousi-dev-secret-change-me-32bx"


def jwt_expire_minutes() -> int:
    try:
        return int(os.environ.get("SHOUSI_JWT_EXPIRE_MINUTES") or "10080")
    except ValueError:
        return 10080


def require_auth() -> bool:
    return _bool("SHOUSI_REQUIRE_AUTH", True)


def cors_origins() -> list[str]:
    raw = os.environ.get("SHOUSI_CORS_ORIGINS") or "http://127.0.0.1:8000,http://localhost:8000,http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:10086,http://localhost:10086"
    return [x.strip() for x in raw.split(",") if x.strip()]


def upload_dir() -> Path:
    raw = os.environ.get("SHOUSI_UPLOAD_DIR")
    path = Path(raw) if raw else SERVER_DIR / "data" / "uploads"
    path.mkdir(parents=True, exist_ok=True)
    return path


def wechat_appid() -> str:
    return os.environ.get("WECHAT_APPID") or ""


def wechat_secret() -> str:
    return os.environ.get("WECHAT_SECRET") or ""


def wechat_mch_id() -> str:
    return os.environ.get("WECHAT_MCH_ID") or ""


def wechat_mch_serial() -> str:
    return os.environ.get("WECHAT_MCH_SERIAL") or ""


def wechat_api_v3_key() -> str:
    return os.environ.get("WECHAT_API_V3_KEY") or ""


def wechat_private_key_path() -> str:
    return os.environ.get("WECHAT_PRIVATE_KEY_PATH") or ""


def wechat_notify_url() -> str:
    return os.environ.get("WECHAT_NOTIFY_URL") or ""


def admin_username() -> str:
    return os.environ.get("SHOUSI_ADMIN_USER") or "admin"


def admin_password() -> str:
    return os.environ.get("SHOUSI_ADMIN_PASSWORD") or "shousi-admin"


def pay_mode() -> str:
    return os.environ.get("SHOUSI_PAY_MODE") or "mock"
