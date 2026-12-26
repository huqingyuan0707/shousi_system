"""个人中心接口：用户资料与资产汇总（优惠券 / 收藏 / 订单数量 / 积分）。"""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Request
from pydantic import BaseModel

from ..config import ORDER_STATUS
from ..services import coupon_service
from ..services.order_service import stock_map  # noqa: F401  (确保库存表初始化与订单模块一致)

router = APIRouter(prefix="/api/profile", tags=["profile"])


class ProfileBody(BaseModel):
    nickname: Any = None
    avatar: Any = None


def _profile_payload(db) -> dict:
    with db.transaction() as data:
        profile = dict(data.get("profile") or {})
        orders = data.get("orders") or []
        favorites = [i for i in (data.get("favorites") or [])]
        stats = {
            "orderCount": len(orders),
            "pendingCount": sum(1 for o in orders if o.get("status") == ORDER_STATUS["PENDING_PAY"]),
            "activeCount": sum(
                1
                for o in orders
                if o.get("status") in (ORDER_STATUS["PENDING_ACCEPT"], ORDER_STATUS["MAKING"], ORDER_STATUS["WAITING_PICKUP"], ORDER_STATUS["DELIVERING"])
            ),
            "completedCount": sum(1 for o in orders if o.get("status") == ORDER_STATUS["COMPLETED"]),
            "favoriteCount": len(favorites),
        }
    profile["nickname"] = profile.get("nickname") or "寿司食客"
    profile["avatar"] = profile.get("avatar") or "🍣"
    profile["memberLevel"] = profile.get("memberLevel") or "银卡会员"
    profile["points"] = int(profile.get("points") or 0)
    profile["couponCounts"] = coupon_service.summary(db)
    profile["stats"] = stats
    return profile


@router.get("")
def get_profile(request: Request):
    return _profile_payload(request.app.state.db)


@router.put("")
def update_profile(request: Request, body: ProfileBody):
    db = request.app.state.db
    with db.transaction() as data:
        profile = data.setdefault("profile", {})
        if body.nickname is not None:
            name = str(body.nickname).strip()[:20]
            if name:
                profile["nickname"] = name
        if body.avatar is not None:
            avatar = str(body.avatar).strip()[:8]
            if avatar:
                profile["avatar"] = avatar
    return _profile_payload(db)