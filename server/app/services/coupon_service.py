"""优惠券服务：按用户钱包列出、核销与退回；过期以 validUntil 与当前日期比较。"""
from __future__ import annotations

import copy

from sqlalchemy.orm import Session

from .. import pricing
from ..clock import today_str
from ..config import format_yuan_number
from ..errors import AppError
from ..models import CouponWallet
from ..seed import seed_coupon_wallet
from . import catalog_service


def is_expired(coupon: dict, today: str | None = None) -> bool:
    day = today or today_str()
    valid = str(coupon.get("validUntil") or "")
    if valid and day > valid:
        return True
    return coupon.get("status") == "expired" and (not valid or day > valid)


def _wallet_map(db: Session, user_id: str) -> dict[str, CouponWallet]:
    seed_coupon_wallet(db, user_id)
    rows = db.query(CouponWallet).filter(CouponWallet.user_id == user_id).all()
    return {r.coupon_id: r for r in rows}


def _decorate(coupon: dict, wallet: CouponWallet | None) -> dict:
    item = copy.deepcopy(coupon)
    if is_expired(coupon):
        state = "expired"
    elif wallet and wallet.used:
        state = "used"
        item["usedAt"] = wallet.used_at
        item["orderNo"] = wallet.order_no
    else:
        state = "available"
    item["state"] = state
    item["thresholdText"] = "满 " + format_yuan_number(coupon["threshold"]) + " 元可用"
    return item


def list_coupons(db: Session, user_id: str, status: str | None = None) -> list:
    wallet = _wallet_map(db, user_id)
    items = [_decorate(c, wallet.get(c["id"])) for c in catalog_service.list_coupons(db)]
    if status in ("available", "used", "expired"):
        items = [c for c in items if c["state"] == status]
    return items


def summary(db: Session, user_id: str) -> dict:
    items = list_coupons(db, user_id)
    counts = {"available": 0, "used": 0, "expired": 0}
    for c in items:
        counts[c["state"]] = counts.get(c["state"], 0) + 1
    return counts


def validate_for_use(db: Session, user_id: str, coupon_id: str, goods_amount: int, cart: list | None = None) -> dict:
    coupon = catalog_service.get_coupon(db, coupon_id)
    if not coupon:
        raise AppError("优惠券不存在")
    if is_expired(coupon):
        raise AppError("优惠券已过期")
    wallet = _wallet_map(db, user_id).get(coupon_id)
    if wallet and wallet.used:
        raise AppError("优惠券已使用")
    applicable = pricing.calc_coupon_applicable_amount(cart, coupon) if cart is not None else goods_amount
    if applicable < coupon["threshold"]:
        if coupon.get("scopeCategoryId") and applicable == 0:
            raise AppError("该优惠券仅限「" + coupon.get("scope", "") + "」商品使用")
        raise AppError("未达到优惠券使用门槛（满 " + format_yuan_number(coupon["threshold"]) + " 元可用）")
    return coupon


def mark_used(db: Session, user_id: str, coupon_id: str, order_no: str, ts: int) -> None:
    wallet = _wallet_map(db, user_id).get(coupon_id)
    if not wallet:
        wallet = CouponWallet(user_id=user_id, coupon_id=coupon_id)
        db.add(wallet)
    wallet.used = True
    wallet.order_no = order_no
    wallet.used_at = ts


def release_for_order(db: Session, user_id: str, order_no: str) -> None:
    rows = db.query(CouponWallet).filter(CouponWallet.user_id == user_id, CouponWallet.order_no == order_no).all()
    for row in rows:
        row.used = False
        row.order_no = None
        row.used_at = None
