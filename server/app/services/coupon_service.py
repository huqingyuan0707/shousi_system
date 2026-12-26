"""优惠券服务：列表（可使用 / 已使用 / 已过期）、核销与退回、下单校验。"""
from __future__ import annotations

import copy

from .. import pricing
from ..config import format_yuan_number
from ..data import COUPONS, get_coupon_by_id
from ..errors import AppError


def _used_map(data: dict) -> dict:
    if not isinstance(data.get("coupons"), dict):
        data["coupons"] = {}
    return data["coupons"]


def _decorate(coupon: dict, used_map: dict) -> dict:
    item = copy.deepcopy(coupon)
    if coupon.get("status") == "expired":
        state = "expired"
    elif used_map.get(coupon["id"], {}).get("used"):
        state = "used"
        item["usedAt"] = used_map[coupon["id"]].get("usedAt")
        item["orderNo"] = used_map[coupon["id"]].get("orderNo")
    else:
        state = "available"
    item["state"] = state
    item["thresholdText"] = "满 " + format_yuan_number(coupon["threshold"]) + " 元可用"
    return item


def list_coupons(db, status: str | None = None) -> list:
    """返回优惠券列表；status 传 available / used / expired 时只返回对应状态。"""
    with db.transaction() as data:
        used_map = copy.deepcopy(_used_map(data))
    items = [_decorate(c, used_map) for c in COUPONS]
    if status in ("available", "used", "expired"):
        items = [c for c in items if c["state"] == status]
    return items


def summary(db) -> dict:
    items = list_coupons(db)
    counts = {"available": 0, "used": 0, "expired": 0}
    for c in items:
        counts[c["state"]] = counts.get(c["state"], 0) + 1
    return counts


def validate_for_use(db, coupon_id: str, goods_amount: int, cart: list | None = None) -> dict:
    """校验优惠券能否用于当前订单，返回券信息。

    cart 传入时按券的适用分类累计「适用商品小计」判断门槛；不传时按 goods_amount。
    """
    coupon = get_coupon_by_id(coupon_id)
    if not coupon:
        raise AppError("优惠券不存在")
    if coupon.get("status") == "expired":
        raise AppError("优惠券已过期")
    with db.transaction() as data:
        used_map = _used_map(data)
        if used_map.get(coupon_id, {}).get("used"):
            raise AppError("优惠券已使用")
    applicable = pricing.calc_coupon_applicable_amount(cart, coupon) if cart is not None else goods_amount
    if applicable < coupon["threshold"]:
        if coupon.get("scopeCategoryId") and applicable == 0:
            raise AppError("该优惠券仅限「" + coupon.get("scope", "") + "」商品使用")
        raise AppError("未达到优惠券使用门槛（满 " + format_yuan_number(coupon["threshold"]) + " 元可用）")
    return coupon


def mark_used(data: dict, coupon_id: str, order_no: str, ts: int) -> None:
    """在订单创建的同一事务内标记优惠券已使用。"""
    used_map = _used_map(data)
    used_map[coupon_id] = {"used": True, "orderNo": order_no, "usedAt": ts}


def release_for_order(data: dict, order_no: str) -> None:
    """取消 / 超时关闭订单时退回已核销的优惠券。"""
    used_map = _used_map(data)
    for cid, info in list(used_map.items()):
        if info.get("orderNo") == order_no:
            used_map.pop(cid, None)