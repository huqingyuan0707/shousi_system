"""优惠券接口：列表（可使用 / 已使用 / 已过期）与数量汇总。"""
from __future__ import annotations

from fastapi import APIRouter, Request

from ..services import coupon_service

router = APIRouter(prefix="/api/coupons", tags=["coupons"])


@router.get("")
def list_coupons(request: Request, status: str = ""):
    db = request.app.state.db
    return {
        "coupons": coupon_service.list_coupons(db, status or None),
        "counts": coupon_service.summary(db),
    }