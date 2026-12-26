"""订单服务：下单、支付、取消、拒单、超时关闭、状态流转、评价、售后。

状态机（对应文档「六、订单状态流转」）：
    PENDING_PAY（待付款） --支付成功--> PENDING_ACCEPT（待接单） --商家接单--> MAKING（制作中）
        |-- 支付超时 --> CLOSED（超时关闭）          |-- 商家拒单 / 用户取消 --> CANCELLED（已取消，退款）
        |-- 用户取消 --> CANCELLED
    MAKING --自取出餐--> WAITING_PICKUP（待取餐） --到店取餐--> COMPLETED
    MAKING --骑手取餐--> DELIVERING（配送中） ------送达----> COMPLETED
"""
from __future__ import annotations

import copy
import random
import time
from datetime import datetime

from .. import cart as cart_util
from .. import pricing
from ..config import (
    DELIVERY_TYPE,
    ORDER_STATUS,
    REFUND_STATUS_TEXT,
    RULES,
    STATUS_TEXT,
    STORES,
    TRANSITIONS,
    format_yuan_number,
    status_text,
)
from ..data import DISHES, get_dish_by_id
from ..errors import AppError
from . import address_service
from . import coupon_service
from . import payment
from .address_service import PHONE_RE

_FILTER_GROUP = {
    "all": None,
    "pending": [ORDER_STATUS["PENDING_PAY"]],
    "awaiting": [ORDER_STATUS["PENDING_ACCEPT"], ORDER_STATUS["MAKING"], ORDER_STATUS["WAITING_PICKUP"], "PAID"],
    "delivering": [ORDER_STATUS["DELIVERING"]],
    "active": [ORDER_STATUS["PENDING_ACCEPT"], ORDER_STATUS["MAKING"], ORDER_STATUS["WAITING_PICKUP"], ORDER_STATUS["DELIVERING"], "PAID"],
    "done": [ORDER_STATUS["COMPLETED"]],
    "closed": [ORDER_STATUS["CANCELLED"], ORDER_STATUS["CLOSED"]],
}


def now_ms(now=None) -> int:
    if now is None:
        return int(time.time() * 1000)
    if isinstance(now, datetime):
        return int(now.timestamp() * 1000)
    return int(now)


def can_transition(from_status: str, to_status: str) -> bool:
    return to_status in (TRANSITIONS.get(from_status) or [])


def _pad(n: int) -> str:
    return f"{n:02d}"


def _present(order: dict | None) -> dict | None:
    """深拷贝并附带展示用状态文案。"""
    if not order:
        return None
    result = copy.deepcopy(order)
    result["statusText"] = status_text(result)
    result.setdefault("refundStatus", "none")
    result["refundStatusText"] = REFUND_STATUS_TEXT.get(result.get("refundStatus") or "none", "")
    return result


def gen_order_no(ts: int, existing: list) -> str:
    d = datetime.fromtimestamp(ts / 1000)
    base = "SS" + str(d.year) + _pad(d.month) + _pad(d.day) + _pad(d.hour) + _pad(d.minute) + _pad(d.second)
    for _ in range(20):
        no = base + str(random.randint(0, 9999)).zfill(4)
        if not any(o.get("orderNo") == no for o in existing):
            return no
    return base + str(int(time.time() * 1000) % 10000).zfill(4)


def _gen_pickup_code(orders: list) -> str:
    used = {
        o.get("pickupCode")
        for o in orders
        if o.get("pickupCode") and o.get("status") not in (ORDER_STATUS["COMPLETED"], ORDER_STATUS["CANCELLED"], ORDER_STATUS["CLOSED"])
    }
    for _ in range(30):
        code = str(random.randint(1000, 9999))
        if code not in used:
            return code
    return str(random.randint(1000, 9999))


# ---------- 库存 ----------
def stock_map(data: dict) -> dict:
    """读取库存表；首次使用时按菜单默认库存初始化（返回同一字典引用，可直接修改）。"""
    if not isinstance(data.get("stock"), dict):
        data["stock"] = {}
    stock = data["stock"]
    for dish in DISHES:
        if dish["id"] not in stock:
            stock[dish["id"]] = dish.get("stock", 0)
    return stock


def _deduct_stock(data: dict, cart: list) -> None:
    stock = stock_map(data)
    for it in cart:
        dish_id = it.get("dishId")
        if dish_id in stock:
            stock[dish_id] = max(0, stock[dish_id] - (it.get("qty") or 0))


def _restore_stock(data: dict, order: dict) -> None:
    stock = stock_map(data)
    for it in order.get("items") or []:
        dish_id = it.get("dishId")
        if dish_id in stock:
            stock[dish_id] = stock[dish_id] + (it.get("qty") or 0)


# ---------- 门店 / 时间 ----------
def resolve_store(store_id) -> dict:
    if not store_id:
        return STORES[0]
    store = next((s for s in STORES if s.get("id") == store_id), None)
    if not store:
        raise AppError("门店不存在")
    return store


def _resolve_store(store_id) -> dict:
    return resolve_store(store_id)


def _normalize_contact(contact) -> dict:
    """到店自取联系人：姓名必填（缺省为「食客」），手机号选填但填写时须为 11 位。"""
    c = contact if isinstance(contact, dict) else {}
    name = str(c.get("name") if c.get("name") is not None else "").strip()[:20] or "食客"
    phone = str(c.get("phone") or "").strip()
    if phone and not PHONE_RE.match(phone):
        raise AppError("请填写正确的 11 位联系手机号")
    return {"name": name, "phone": phone}


# ---------- 超时关闭 ----------
def _expire_if_needed(order: dict, ts: int) -> dict:
    """待支付订单超过支付时限则关闭。"""
    if order.get("status") == ORDER_STATUS["PENDING_PAY"] and ts >= order.get("payDeadline", 0):
        return dict(order, status=ORDER_STATUS["CLOSED"], closedAt=ts, updatedAt=ts)
    return order


def _refresh_expired(data: dict, ts: int) -> list:
    """读取前统一清理超时未支付订单（退回库存与已核销优惠券），返回按创建时间倒序的列表。"""
    orders = data["orders"]
    changed = False
    nxt = []
    for o in orders:
        n = _expire_if_needed(o, ts)
        if n is not o:
            changed = True
            coupon_service.release_for_order(data, o.get("orderNo"))
            _restore_stock(data, o)
        nxt.append(n)
    if changed:
        data["orders"] = nxt
    return sorted(nxt, key=lambda o: o.get("createdAt", 0), reverse=True)


def match_filter(order: dict, filter_id: str) -> bool:
    statuses = _FILTER_GROUP.get(filter_id or "all")
    if statuses is None:
        return True
    return order.get("status") in statuses


def list_orders(db, now=None, filter_id: str = "all") -> list:
    ts = now_ms(now)
    with db.transaction() as data:
        orders = _refresh_expired(data, ts)
        result = [_present(o) for o in orders if match_filter(o, filter_id)]
    return result


def get_order(db, order_no: str, now=None):
    ts = now_ms(now)
    with db.transaction() as data:
        orders = _refresh_expired(data, ts)
        found = next((o for o in orders if o.get("orderNo") == order_no), None)
        return _present(found) if found else None


# ---------- 创建订单 ----------
def create_order(db, params: dict | None) -> dict:
    """创建订单：按服务端菜单重新计算金额、校验库存与门店规则，返回待支付订单。"""
    p = params if isinstance(params, dict) else {}
    ts = now_ms(p.get("now"))
    raw_cart = p.get("cart") if isinstance(p.get("cart"), list) else []
    if not raw_cart:
        raise AppError("购物车为空，请先选择菜品")

    delivery_type = (
        DELIVERY_TYPE["PICKUP"] if p.get("deliveryType") == DELIVERY_TYPE["PICKUP"] else DELIVERY_TYPE["DELIVERY"]
    )
    store = _resolve_store(p.get("storeId"))
    if delivery_type == DELIVERY_TYPE["DELIVERY"] and not store.get("supportsDelivery", True):
        raise AppError("当前门店不支持配送，请切换门店或选择到店自取")

    # 取餐 / 配送信息校验（不依赖库存，先于事务完成）
    address = None
    contact = None
    pickup_time = None
    delivery_time = None
    if delivery_type == DELIVERY_TYPE["DELIVERY"]:
        address = address_service.normalize_address(p.get("address"))
        delivery_time = str(p.get("deliveryTime") or "尽快送达").strip()[:30] or "尽快送达"
    else:
        contact = _normalize_contact(p.get("contact"))
        pickup_time = str(p.get("pickupTime") or "").strip()[:30]
        if not pickup_time:
            raise AppError("请选择取餐时间")

    remark = str("" if p.get("remark") is None else p.get("remark")).strip()[:100]
    estimate_minutes = (
        store["pickupEstimateMinutes"]
        if delivery_type == DELIVERY_TYPE["PICKUP"]
        else store["deliveryEstimateMinutes"]
    )

    with db.transaction() as data:
        stock = stock_map(data)
        cart = cart_util.cart_from_raw(raw_cart, stock)
        if not cart:
            raise AppError("购物车为空，请先选择菜品")

        base_amounts = pricing.calc_order_amounts(cart, delivery_type)
        if not base_amounts["canCheckout"]:
            if base_amounts["minOrderShortfall"] > 0:
                raise AppError(
                    "外卖配送满 "
                    + format_yuan_number(RULES["minOrderAmount"])
                    + " 元起送，还差 "
                    + format_yuan_number(base_amounts["minOrderShortfall"])
                    + " 元"
                )
            raise AppError("购物车为空，请先选择菜品")

        coupon = None
        if p.get("couponId"):
            coupon = coupon_service.validate_for_use(
                db, str(p.get("couponId")), base_amounts["goodsAmount"], cart
            )

        amounts = pricing.calc_order_amounts(cart, delivery_type, coupon)

        orders = data["orders"]
        order = {
            "orderNo": gen_order_no(ts, orders),
            "status": ORDER_STATUS["PENDING_PAY"],
            "deliveryType": delivery_type,
            "storeId": store["id"],
            "storeName": store["fullName"],
            "items": [
                {
                    "key": it.get("key") or (str(it.get("dishId")) + "|" + (it.get("specText") or "")),
                    "dishId": it.get("dishId"),
                    "name": it.get("name"),
                    "image": it.get("image") or "",
                    "specText": it.get("specText") or "默认规格",
                    "selections": it.get("selections") or [],
                    "unitPrice": it.get("unitPrice"),
                    "qty": it.get("qty"),
                    "subtotal": it.get("unitPrice") * it.get("qty"),
                }
                for it in cart
            ],
            "count": amounts["count"],
            "goodsAmount": amounts["goodsAmount"],
            "packingFee": amounts["packingFee"],
            "deliveryFee": amounts["deliveryFee"],
            "couponId": coupon["id"] if coupon else None,
            "couponTitle": coupon["title"] if coupon else None,
            "couponDiscount": amounts["couponDiscount"],
            "totalAmount": amounts["totalAmount"],
            "address": address,
            "contact": contact,
            "pickupStore": (
                {
                    "id": store["id"],
                    "name": store["fullName"],
                    "address": store["address"],
                    "phone": store["phone"],
                    "businessHours": store["businessHours"],
                }
                if delivery_type == DELIVERY_TYPE["PICKUP"]
                else None
            ),
            "pickupCode": None,
            "pickupTime": pickup_time,
            "deliveryTime": delivery_time,
            "remark": remark,
            "createdAt": ts,
            "estimatedAt": ts + estimate_minutes * 60 * 1000,
            "payDeadline": ts + RULES["payTimeoutMinutes"] * 60 * 1000,
            "paidAt": None,
            "acceptedAt": None,
            "pickupReadyAt": None,
            "deliveringAt": None,
            "completedAt": None,
            "cancelledAt": None,
            "closedAt": None,
            "refundedAt": None,
            "payChannel": None,
            "transactionId": None,
            "cancelReason": None,
            "cancelledBy": None,
            "refundStatus": "none",
            "reviewed": False,
            "review": None,
            "afterSale": None,
            "updatedAt": ts,
        }
        orders.insert(0, order)
        data["orders"] = orders
        _deduct_stock(data, cart)
        if coupon:
            coupon_service.mark_used(data, coupon["id"], order["orderNo"], ts)
        return _present(order)


# ---------- 支付 ----------
async def pay_order(
    db, order_no: str, now=None, pay_time=None, channel: str | None = None, simulate_fail: bool = False
) -> dict:
    """支付订单：幂等（已支付直接返回）；取消/超时关闭的订单不可支付。

    支付成功 -> PENDING_ACCEPT（待接单）；自取订单同时生成取餐码。
    """
    ts = now_ms(now)
    with db.transaction() as data:
        orders = _refresh_expired(data, ts)
        idx = next((i for i, o in enumerate(orders) if o.get("orderNo") == order_no), -1)
        if idx < 0:
            raise AppError("订单不存在", 404)
        order = orders[idx]

        if order["status"] in (
            ORDER_STATUS["PENDING_ACCEPT"],
            ORDER_STATUS["MAKING"],
            ORDER_STATUS["WAITING_PICKUP"],
            ORDER_STATUS["DELIVERING"],
            ORDER_STATUS["COMPLETED"],
            "PAID",
        ):
            return _present(order)  # 幂等：不重复扣款
        if order["status"] == ORDER_STATUS["CANCELLED"]:
            raise AppError("订单已取消，无法支付")
        if order["status"] == ORDER_STATUS["CLOSED"]:
            raise AppError("订单已超时关闭，请重新下单")
        if order["status"] != ORDER_STATUS["PENDING_PAY"]:
            raise AppError("当前订单状态不可支付")

    result = await payment.pay(order, channel, simulate_fail=simulate_fail)
    if not result or not result.get("success"):
        raise AppError((result or {}).get("message") or "支付失败，请重试")

    pay_ts = now_ms(pay_time) if pay_time is not None else (ts if now is not None else now_ms())

    # 支付期间订单可能已被取消/超时关闭，重新读取最新状态
    with db.transaction() as data:
        latest_list = data["orders"]
        latest_idx = next((i for i, o in enumerate(latest_list) if o.get("orderNo") == order_no), -1)
        if latest_idx < 0:
            raise AppError("订单不存在", 404)
        latest = latest_list[latest_idx]
        if latest["status"] != ORDER_STATUS["PENDING_PAY"]:
            raise AppError(
                "支付期间订单状态已变更（"
                + STATUS_TEXT.get(latest["status"], latest["status"])
                + "），未完成支付"
            )
        paid = dict(
            latest,
            status=ORDER_STATUS["PENDING_ACCEPT"],
            paidAt=pay_ts,
            payChannel=result.get("channel") or "wechat",
            transactionId=result.get("transactionId") or "",
            updatedAt=pay_ts,
        )
        if paid.get("deliveryType") == DELIVERY_TYPE["PICKUP"] and not paid.get("pickupCode"):
            paid["pickupCode"] = _gen_pickup_code(latest_list)
        latest_list[latest_idx] = paid
        data["orders"] = latest_list
        return _present(paid)


# ---------- 取消 / 拒单 ----------
def cancel_order(db, order_no: str, now=None, reason=None) -> dict:
    """取消订单：待付款 / 待接单可取消；重复取消幂等；退回库存与优惠券，已支付订单模拟原路退款。"""
    ts = now_ms(now)
    cancel_reason = str(reason or "").strip()[:50] or "用户取消"
    with db.transaction() as data:
        orders = _refresh_expired(data, ts)
        idx = next((i for i, o in enumerate(orders) if o.get("orderNo") == order_no), -1)
        if idx < 0:
            raise AppError("订单不存在", 404)
        order = orders[idx]
        if order["status"] == ORDER_STATUS["CANCELLED"]:
            return _present(order)
        if order["status"] == ORDER_STATUS["CLOSED"]:
            raise AppError("订单已超时关闭")
        if order["status"] == ORDER_STATUS["COMPLETED"]:
            raise AppError("订单已完成，无法取消")
        if order["status"] not in (ORDER_STATUS["PENDING_PAY"], ORDER_STATUS["PENDING_ACCEPT"]):
            raise AppError("商家已接单，无法取消，请联系商家")

        was_paid = order["status"] == ORDER_STATUS["PENDING_ACCEPT"] or bool(order.get("paidAt"))
        changes = {
            "status": ORDER_STATUS["CANCELLED"],
            "cancelledAt": ts,
            "cancelledBy": "user",
            "cancelReason": cancel_reason,
            "updatedAt": ts,
        }
        if was_paid:
            changes.update({"refundStatus": "refunded", "refundedAt": ts})
        nxt = dict(order, **changes)
        orders[idx] = nxt
        data["orders"] = orders
        coupon_service.release_for_order(data, order_no)
        _restore_stock(data, nxt)
        return _present(nxt)


def reject_order(db, order_no: str, reason, now=None) -> dict:
    """商家拒单：仅待接单订单可拒单；必须填写拒单原因；退回库存与优惠券并模拟退款。"""
    ts = now_ms(now)
    text = str(reason or "").strip()[:50]
    if not text:
        raise AppError("请填写拒单原因")
    with db.transaction() as data:
        orders = _refresh_expired(data, ts)
        idx = next((i for i, o in enumerate(orders) if o.get("orderNo") == order_no), -1)
        if idx < 0:
            raise AppError("订单不存在", 404)
        order = orders[idx]
        if order["status"] == ORDER_STATUS["CANCELLED"]:
            return _present(order)
        if order["status"] != ORDER_STATUS["PENDING_ACCEPT"]:
            raise AppError("仅待接单订单可以拒单")
        nxt = dict(
            order,
            status=ORDER_STATUS["CANCELLED"],
            cancelledAt=ts,
            cancelledBy="merchant",
            cancelReason=text,
            refundStatus="refunded",
            refundedAt=ts,
            updatedAt=ts,
        )
        orders[idx] = nxt
        data["orders"] = orders
        coupon_service.release_for_order(data, order_no)
        _restore_stock(data, nxt)
        return _present(nxt)


# ---------- 状态流转 ----------
def transition_order(db, order_no: str, to_status: str, now=None, reason=None) -> dict:
    """通用状态流转（供商家端/骑手端或后端回调复用，用户端仅用于演示按钮）。"""
    ts = now_ms(now)
    with db.transaction() as data:
        orders = _refresh_expired(data, ts)
        idx = next((i for i, o in enumerate(orders) if o.get("orderNo") == order_no), -1)
        if idx < 0:
            raise AppError("订单不存在", 404)
        order = orders[idx]
        if order["status"] == to_status:
            return _present(order)
        if to_status not in TRANSITIONS:
            raise AppError("未知的订单状态：" + str(to_status))
        if to_status == ORDER_STATUS["DELIVERING"] and order["deliveryType"] != DELIVERY_TYPE["DELIVERY"]:
            raise AppError("自提订单无需配送")
        if to_status == ORDER_STATUS["WAITING_PICKUP"] and order["deliveryType"] != DELIVERY_TYPE["PICKUP"]:
            raise AppError("外卖订单请选择配送中")
        if not can_transition(order["status"], to_status):
            raise AppError(
                "订单状态不可由「"
                + status_text(order)
                + "」变更为「"
                + STATUS_TEXT.get(to_status, to_status)
                + "」"
            )

        changes = {"status": to_status, "updatedAt": ts}
        if to_status == ORDER_STATUS["MAKING"]:
            changes["acceptedAt"] = ts
        elif to_status == ORDER_STATUS["WAITING_PICKUP"]:
            changes["pickupReadyAt"] = ts
        elif to_status == ORDER_STATUS["DELIVERING"]:
            changes["deliveringAt"] = ts
        elif to_status == ORDER_STATUS["COMPLETED"]:
            changes["completedAt"] = ts
        elif to_status == ORDER_STATUS["CANCELLED"]:
            text = str(reason or "").strip()[:50] or "商家拒单"
            changes.update(
                {
                    "cancelledAt": ts,
                    "cancelledBy": "merchant",
                    "cancelReason": text,
                }
            )
            if order["status"] == ORDER_STATUS["PENDING_ACCEPT"]:
                changes.update({"refundStatus": "refunded", "refundedAt": ts})
        elif to_status == ORDER_STATUS["CLOSED"]:
            changes["closedAt"] = ts

        nxt = dict(order, **changes)
        orders[idx] = nxt
        data["orders"] = orders
        if to_status in (ORDER_STATUS["CANCELLED"], ORDER_STATUS["CLOSED"]):
            coupon_service.release_for_order(data, order_no)
            _restore_stock(data, nxt)
        return _present(nxt)


# ---------- 评价 ----------
def _score(value, name: str, required: bool = False, default: int | None = None) -> int | None:
    if value is None or value == "":
        if required:
            raise AppError("请选择" + name)
        return default
    try:
        n = int(value)
    except (TypeError, ValueError):
        raise AppError(name + "格式不正确")
    if n < 1 or n > 5:
        raise AppError(name + "需为 1-5 星")
    return n


def review_order(db, order_no: str, params: dict | None, now=None) -> dict:
    """订单评价：仅已完成且未评价的订单可提交；图片最多 3 张。"""
    p = params if isinstance(params, dict) else {}
    ts = now_ms(now)
    rating = _score(p.get("rating"), "总体评分", required=True)
    taste = _score(p.get("taste"), "口味评分", default=rating)
    packaging = _score(p.get("packaging"), "包装评分", default=rating)
    service = _score(p.get("service"), "服务评分", default=rating)
    content = str(p.get("content") or "").strip()[:300]
    raw_images = p.get("images") if isinstance(p.get("images"), list) else []
    images = [str(i) for i in raw_images if isinstance(i, str) and i.strip()][:3]

    with db.transaction() as data:
        orders = data["orders"]
        idx = next((i for i, o in enumerate(orders) if o.get("orderNo") == order_no), -1)
        if idx < 0:
            raise AppError("订单不存在", 404)
        order = orders[idx]
        if order.get("status") != ORDER_STATUS["COMPLETED"]:
            raise AppError("订单完成后才能评价")
        if order.get("reviewed"):
            raise AppError("该订单已评价")
        review = {
            "rating": rating,
            "taste": taste,
            "packaging": packaging,
            "service": service,
            "content": content,
            "images": images,
            "anonymous": bool(p.get("anonymous")),
            "createdAt": ts,
        }
        nxt = dict(order, reviewed=True, review=review, updatedAt=ts)
        orders[idx] = nxt
        data["orders"] = orders
        data.setdefault("reviews", []).append({"orderNo": order_no, **review})
        return _present(nxt)


# ---------- 售后 ----------
def apply_after_sale(db, order_no: str, params: dict | None, now=None) -> dict:
    """申请售后：已支付且未取消/关闭的订单可申请；审核中禁止重复申请。"""
    p = params if isinstance(params, dict) else {}
    ts = now_ms(now)
    sale_type = str(p.get("type") or "仅退款").strip()[:20]
    reason = str(p.get("reason") or "").strip()[:200]
    if not reason:
        raise AppError("请填写售后原因")
    with db.transaction() as data:
        orders = data["orders"]
        idx = next((i for i, o in enumerate(orders) if o.get("orderNo") == order_no), -1)
        if idx < 0:
            raise AppError("订单不存在", 404)
        order = orders[idx]
        if order.get("status") in (ORDER_STATUS["PENDING_PAY"], ORDER_STATUS["CANCELLED"], ORDER_STATUS["CLOSED"]):
            raise AppError("当前订单状态不支持申请售后")
        existing = order.get("afterSale")
        if existing:
            if existing.get("status") == "pending":
                raise AppError("售后审核中，请勿重复申请")
            raise AppError("该订单已申请过售后")
        after_sale = {
            "id": "as" + str(ts),
            "type": sale_type,
            "reason": reason,
            "status": "pending",
            "progressText": "商家审核中",
            "appliedAt": ts,
        }
        nxt = dict(order, afterSale=after_sale, updatedAt=ts)
        orders[idx] = nxt
        data["orders"] = orders
        return _present(nxt)