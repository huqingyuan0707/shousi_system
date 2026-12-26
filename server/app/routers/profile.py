"""个人中心接口：用户资料与资产汇总。"""
from __future__ import annotations

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..auth import current_user, get_db_session
from ..config import ORDER_STATUS
from ..models import Favorite, Order, User
from ..services import coupon_service

router = APIRouter(prefix="/api/profile", tags=["profile"])


class ProfileBody(BaseModel):
    nickname: str | None = Field(default=None, max_length=20)
    avatar: str | None = Field(default=None, max_length=200)


def _profile_payload(db: Session, user: User) -> dict:
    orders = db.query(Order).filter(Order.user_id == user.id).all()
    favorites = db.query(Favorite).filter(Favorite.user_id == user.id).all()
    stats = {
        "orderCount": len(orders),
        "pendingCount": sum(1 for o in orders if o.status == ORDER_STATUS["PENDING_PAY"]),
        "activeCount": sum(
            1
            for o in orders
            if o.status
            in (
                ORDER_STATUS["PENDING_ACCEPT"],
                ORDER_STATUS["MAKING"],
                ORDER_STATUS["WAITING_PICKUP"],
                ORDER_STATUS["DELIVERING"],
            )
        ),
        "completedCount": sum(1 for o in orders if o.status == ORDER_STATUS["COMPLETED"]),
        "favoriteCount": len(favorites),
    }
    return {
        "nickname": user.nickname or "食客",
        "avatar": user.avatar or "食",
        "memberLevel": user.member_level or "黄金会员",
        "points": int(user.points or 0),
        "couponCounts": coupon_service.summary(db, user.id),
        "stats": stats,
    }


@router.get("")
def get_profile(db: Session = Depends(get_db_session), user: User = Depends(current_user)):
    return _profile_payload(db, user)


@router.put("")
def update_profile(body: ProfileBody, db: Session = Depends(get_db_session), user: User = Depends(current_user)):
    if body.nickname is not None:
        name = body.nickname.strip()[:20]
        if name:
            user.nickname = name
    if body.avatar is not None:
        avatar = body.avatar.strip()[:200]
        if avatar:
            user.avatar = avatar
    db.flush()
    return _profile_payload(db, user)
