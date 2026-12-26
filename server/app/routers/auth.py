"""登录：演示昵称登录、微信 code 登录、商家登录。"""
from __future__ import annotations

import uuid

import httpx
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..auth import create_token, get_db_session
from ..clock import now_ms
from ..errors import AppError
from ..models import User
from ..seed import MERCHANT_ID, seed_coupon_wallet
from ..settings import admin_password, admin_username, wechat_appid, wechat_secret

router = APIRouter(prefix="/api", tags=["auth"])


class LoginBody(BaseModel):
    nickname: str | None = Field(default="食客", max_length=20)


class WechatLoginBody(BaseModel):
    code: str = Field(min_length=1, max_length=128)
    nickname: str | None = Field(default=None, max_length=20)


class AdminLoginBody(BaseModel):
    username: str
    password: str


def _user_payload(user: User, token: str) -> dict:
    return {
        "token": token,
        "user": {
            "id": user.id,
            "nickname": user.nickname,
            "avatar": user.avatar,
            "memberLevel": user.member_level,
            "points": user.points,
            "role": user.role,
        },
    }


def _get_or_create_user(db: Session, *, openid: str | None, nickname: str) -> User:
    user = None
    if openid:
        user = db.query(User).filter(User.openid == openid).one_or_none()
    if not user:
        user = User(
            id="u" + uuid.uuid4().hex[:16],
            openid=openid,
            nickname=nickname or "食客",
            avatar=(nickname or "食")[:1],
            member_level="黄金会员",
            points=320,
            role="user",
            created_at=now_ms(),
        )
        db.add(user)
        db.flush()
        seed_coupon_wallet(db, user.id)
    elif nickname:
        user.nickname = nickname[:20]
    db.flush()
    return user


@router.post("/auth/login")
def login(body: LoginBody, db: Session = Depends(get_db_session)):
    nickname = (body.nickname or "").strip()[:20] or "食客"
    user = _get_or_create_user(db, openid="nick:" + nickname, nickname=nickname)
    return _user_payload(user, create_token(user))


@router.post("/auth/wechat")
def wechat_login(body: WechatLoginBody, db: Session = Depends(get_db_session)):
    code = body.code.strip()
    openid = None
    appid = wechat_appid()
    secret = wechat_secret()
    if appid and secret:
        try:
            res = httpx.get(
                "https://api.weixin.qq.com/sns/jscode2session",
                params={"appid": appid, "secret": secret, "js_code": code, "grant_type": "authorization_code"},
                timeout=8,
            )
            data = res.json()
        except Exception:
            raise AppError("微信登录失败，请重试")
        openid = data.get("openid")
        if not openid:
            raise AppError(data.get("errmsg") or "微信登录失败")
    else:
        # 未配置正式 AppID 时，用 code 派生稳定 openid，便于本地与 CI
        openid = "mock:" + code
    nickname = (body.nickname or "").strip()[:20] or "食客"
    user = _get_or_create_user(db, openid=openid, nickname=nickname)
    return _user_payload(user, create_token(user))


@router.post("/admin/login")
def admin_login(body: AdminLoginBody, db: Session = Depends(get_db_session)):
    if body.username != admin_username() or body.password != admin_password():
        raise AppError("商家账号或密码错误", 401)
    user = db.get(User, MERCHANT_ID)
    if not user:
        raise AppError("商家账号未初始化", 500)
    return _user_payload(user, create_token(user))
