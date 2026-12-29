"""JWT 签发与当前用户解析。"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, Request
from sqlalchemy.orm import Session

from .clock import now_ms
from .errors import AppError
from .models import User
from .settings import jwt_expire_minutes, jwt_secret, require_auth

ALGORITHM = "HS256"
DEMO_USER_ID = "u_demo"


def create_token(user: User) -> str:
    exp = datetime.now(timezone.utc) + timedelta(minutes=jwt_expire_minutes())
    payload = {"sub": user.id, "role": user.role, "exp": exp}
    return jwt.encode(payload, jwt_secret(), algorithm=ALGORITHM)


def decode_token(token: str) -> dict:
    try:
        return jwt.decode(token, jwt_secret(), algorithms=[ALGORITHM])
    except jwt.PyJWTError:
        raise AppError("登录已失效，请重新登录", 401)


def _bearer(request: Request) -> str | None:
    header = request.headers.get("Authorization") or ""
    if header.lower().startswith("bearer "):
        return header[7:].strip()
    return None


def get_db_session(request: Request):
    db: Session = request.app.state.session_factory()
    try:
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def _load_user(db: Session, user_id: str) -> User:
    user = db.get(User, user_id)
    if not user:
        raise AppError("用户不存在", 401)
    return user


def current_user(request: Request, db: Session = Depends(get_db_session)) -> User:
    token = _bearer(request)
    if token:
        data = decode_token(token)
        return _load_user(db, data.get("sub") or "")
    if not require_auth() or getattr(request.app.state, "auth_optional", False):
        user = db.get(User, DEMO_USER_ID)
        if user:
            return user
    raise AppError("请先登录", 401)


def optional_user(request: Request, db: Session = Depends(get_db_session)) -> User | None:
    token = _bearer(request)
    if token:
        try:
            data = decode_token(token)
            user = db.get(User, data.get("sub") or "")
            if user:
                return user
        except AppError:
            pass
        # 过期或失效的旧 token 不影响公开接口，按游客处理
    if not require_auth() or getattr(request.app.state, "auth_optional", False):
        return db.get(User, DEMO_USER_ID)
    return None


def current_merchant(request: Request, db: Session = Depends(get_db_session)) -> User:
    user = current_user(request, db)
    if user.role != "merchant":
        raise AppError("需要商家身份", 403)
    return user


def ensure_demo_user(db: Session) -> User:
    user = db.get(User, DEMO_USER_ID)
    if user:
        return user
    user = User(
        id=DEMO_USER_ID,
        openid="demo-openid",
        nickname="食客",
        avatar="食",
        member_level="黄金会员",
        points=320,
        role="user",
        created_at=now_ms(),
    )
    db.add(user)
    db.flush()
    return user
