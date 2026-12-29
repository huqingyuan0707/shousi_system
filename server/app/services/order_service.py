"""订单服务：下单、支付、取消、拒单、超时关闭、状态流转、评价、售后。按用户隔离。"""
from __future__ import annotations

import copy
import random
from datetime import datetime

from sqlalchemy.orm import Session

from .. import cache
from .. import cart as cart_util
from .. import pricing
from ..clock import now_ms
from ..config import (
    DELIVERY_TYPE,
    ORDER_STATUS,
    REFUND_STATUS_TEXT,
    STATUS_TEXT,
    TRANSITIONS,
    format_yuan_number,
    status_text,
)
from ..errors import AppError
from ..hours import is_open_now, is_valid_slot
from ..models import Order, Payment, User
from ..schema import apply_order_fields, order_to_dict
from . import address_service
from . import catalog_service
from . import coupon_service
from . import payment
from . import stock_service
from .address_service import PHONE_RE

_FILTER_GROUP = {
    "all": None,
    "pending": [ORDER_STATUS["PENDING_PAY"]],
    "awaiting": [ORDER_STATUS["PENDING_ACCEPT"], ORDER_STATUS["MAKING"], ORDER_STATUS["WAITING_PICKUP"], "PAID"],
    "delivering": [ORDER_STATUS["DELIVERING"]],
    "active": [
        ORDER_STATUS["PENDING_ACCEPT"],
        ORDER_STATUS["MAKING"],
        ORDER_STATUS["WAITING_PICKUP"],
        ORDER_STATUS["DELIVERING"],
        "PAID",
    ],
    "done": [ORDER_STATUS["COMPLETED"]],
    "closed": [ORDER_STATUS["CANCELLED"], ORDER_STATUS["CLOSED"]],
}


def can_transition(from_status: str, to_status: str) -> bool:
    return to_status in (TRANSITIONS.get(from_status) or [])


def _pad(n: int) -> str:
    return f"{n:02d}"


def _present(order: dict | None) -> dict | None:
    if not order:
        return None
    result = copy.deepcopy(order)
    result["statusText"] = status_text(result)
    result.setdefault("refundStatus", "none")
    result["refundStatusText"] = REFUND_STATUS_TEXT.get(result.get("refundStatus") or "none", "")
    return result


def gen_order_no(ts: int, db: Session) -> str:
    d = datetime.fromtimestamp(ts / 1000)
    base = "SS" + str(d.year) + _pad(d.month) + _pad(d.day) + _pad(d.hour) + _pad(d.minute) + _pad(d.second)
    for _ in range(20):
        no = base + str(random.randint(0, 9999)).zfill(4)
        if db.get(Order, no) is None:
            return no
    return base + str(now_ms() % 10000).zfill(4)


def _gen_pickup_code(db: Session) -> str:
    used = {
        row.pickup_code or order_to_dict(row).get("pickupCode")
        for row in db.query(Order).all()
        if (row.pickup_code or order_to_dict(row).get("pickupCode"))
        and row.status not in (ORDER_STATUS["COMPLETED"], ORDER_STATUS["CANCELLED"], ORDER_STATUS["CLOSED"])
    }
    for _ in range(30):
        code = str(random.randint(1000, 9999))
        if code not in used:
            return code
    return str(random.randint(1000, 9999))


def resolve_store(db: Session, store_id) -> dict:
    store = catalog_service.get_store(db, store_id)
    if not store:
        raise AppError("门店不存在")
    return store


def _normalize_contact(contact) -> dict:
    c = contact if isinstance(contact, dict) else {}
    name = str(c.get("name") if c.get("name") is not None else "").strip()[:20] or "食客"
    phone = str(c.get("phone") or "").strip()
    if phone and not PHONE_RE.match(phone):
        raise AppError("请填写正确的 11 位联系手机号")
    return {"name": name, "phone": phone}


def _save(db: Session, payload: dict) -> dict:
    row = db.get(Order, payload["orderNo"])
    if not row:
        row = Order(
            order_no=payload["orderNo"],
            user_id=payload["userId"],
            store_id=payload["storeId"],
            status=payload["status"],
            created_at=payload["createdAt"],
            pay_deadline=payload.get("payDeadline") or 0,
        )
        db.add(row)
    apply_order_fields(row, payload)
    db.flush()
    return payload


def _expire_row(db: Session, row: Order, ts: int) -> Order:
    payload = order_to_dict(row)
    if row.status == ORDER_STATUS["PENDING_PAY"] and ts >= (row.pay_deadline or payload.get("payDeadline") or 0):
        payload.update({"status": ORDER_STATUS["CLOSED"], "closedAt": ts, "updatedAt": ts})
        coupon_service.release_for_order(db, row.user_id, row.order_no)
        stock_service.restore(db, row.store_id, payload)
        _save(db, payload)
        db.refresh(row)
    return row


def refresh_expired(db: Session, ts: int | None = None, user_id: str | None = None) -> None:
    ts = now_ms() if ts is None else ts
    q = db.query(Order).filter(Order.status == ORDER_STATUS["PENDING_PAY"])
    if user_id:
        q = q.filter(Order.user_id == user_id)
    for row in q.all():
        _expire_row(db, row, ts)


def match_filter(order: dict, filter_id: str) -> bool:
    statuses = _FILTER_GROUP.get(filter_id or "all")
    if statuses is None:
        return True
    return order.get("status") in statuses


def _query_orders(db: Session, user_id: str | None, filter_id: str) -> list[dict]:
    refresh_expired(db, user_id=user_id)
    q = db.query(Order)
    if user_id:
        q = q.filter(Order.user_id == user_id)
    rows = q.order_by(Order.created_at.desc()).all()
    result = []
    for row in rows:
        payload = order_to_dict(row)
        payload["status"] = row.status
        if match_filter(payload, filter_id):
            result.append(_present(payload))
    return result


def list_orders(db: Session, user_id: str, filter_id: str = "all", page: int | None = None, page_size: int = 10) -> dict:
    items = _query_orders(db, user_id, filter_id)
    if page is None:
        return {"orders": items, "total": len(items), "page": 1, "pageSize": len(items) or page_size, "hasMore": False}
    page = max(1, int(page))
    page_size = min(50, max(1, int(page_size or 10)))
    start = (page - 1) * page_size
    chunk = items[start : start + page_size]
    return {
        "orders": chunk,
        "total": len(items),
        "page": page,
        "pageSize": page_size,
        "hasMore": start + page_size < len(items),
    }


def list_all_orders(db: Session, filter_id: str = "all", store_id: str | None = None, keyword: str | None = None) -> list:
    items = _query_orders(db, None, filter_id)
    if store_id:
        items = [o for o in items if o.get("storeId") == store_id]
    text = str(keyword or "").strip().lower()
    if text:
        items = [
            o
            for o in items
            if text in str(o.get("orderNo") or "").lower()
            or text in str(o.get("pickupCode") or "").lower()
            or text in str((o.get("contact") or {}).get("name") or "").lower()
            or text in str((o.get("address") or {}).get("name") or "").lower()
            or text in str((o.get("address") or {}).get("phone") or "").lower()
            or text in str((o.get("contact") or {}).get("phone") or "").lower()
        ]
    return items


def find_pickup_order(db: Session, pickup_code: str, store_id: str | None = None) -> dict | None:
    code = str(pickup_code or "").strip()
    if not code:
        return None
    matches = [order for order in list_all_orders(db, "all", store_id) if str(order.get("pickupCode") or "") == code]
    waiting = [order for order in matches if order.get("status") == "WAITING_PICKUP"]
    if waiting:
        return waiting[0]
    return matches[0] if matches else None


def admin_overview(db: Session, store_id: str | None = None) -> dict:
    orders = list_all_orders(db, "all", store_id)
    ts = now_ms()
    day = datetime.fromtimestamp(ts / 1000)
    start = int(datetime(day.year, day.month, day.day).timestamp() * 1000)
    today = [o for o in orders if int(o.get("createdAt") or 0) >= start]
    paid_today = [o for o in today if o.get("paidAt") and o.get("status") not in ("CANCELLED", "CLOSED")]
    pending_sales = [s for s in list_after_sales(db) if s.get("status") == "pending" and (not store_id or s.get("storeId") == store_id)]
    counts = {
        "pendingPay": 0,
        "pendingAccept": 0,
        "making": 0,
        "waitingPickup": 0,
        "delivering": 0,
        "completed": 0,
        "closed": 0,
    }
    mapping = {
        "PENDING_PAY": "pendingPay",
        "PENDING_ACCEPT": "pendingAccept",
        "MAKING": "making",
        "WAITING_PICKUP": "waitingPickup",
        "DELIVERING": "delivering",
        "COMPLETED": "completed",
        "CANCELLED": "closed",
        "CLOSED": "closed",
    }
    for order in orders:
        key = mapping.get(order.get("status") or "")
        if key:
            counts[key] += 1
    return {
        "storeId": store_id,
        "todayOrderCount": len(today),
        "todayPaidCount": len(paid_today),
        "todayRevenue": sum(int(o.get("totalAmount") or 0) for o in paid_today),
        "pendingAfterSales": len(pending_sales),
        "counts": counts,
        "recentOrders": orders[:8],
    }


def get_order(db: Session, order_no: str, user_id: str | None = None, merchant: bool = False):
    refresh_expired(db, user_id=None if merchant else user_id)
    row = db.get(Order, order_no)
    if not row:
        return None
    if not merchant and user_id and row.user_id != user_id:
        return None
    payload = order_to_dict(row)
    payload["status"] = row.status
    return _present(payload)


def create_order(db: Session, user: User, params: dict | None) -> dict:
    p = params if isinstance(params, dict) else {}
    ts = now_ms(p.get("now"))
    latest = db.query(Order).order_by(Order.created_at.desc()).first()
    if latest and latest.created_at >= ts:
        ts = latest.created_at + 1
    raw_cart = p.get("cart") if isinstance(p.get("cart"), list) else []
    if not raw_cart:
        raise AppError("购物车为空，请先选择菜品")

    delivery_type = DELIVERY_TYPE["PICKUP"] if p.get("deliveryType") == DELIVERY_TYPE["PICKUP"] else DELIVERY_TYPE["DELIVERY"]
    store = resolve_store(db, p.get("storeId"))
    if not is_open_now(store, ts):
        raise AppError("门店已打烊，营业时间 " + str(store.get("businessHours") or ""))
    if delivery_type == DELIVERY_TYPE["DELIVERY"] and not store.get("supportsDelivery", True):
        raise AppError("当前门店不支持配送，请切换门店或选择到店自取")

    address = None
    contact = None
    pickup_time = None
    delivery_time = None
    if delivery_type == DELIVERY_TYPE["DELIVERY"]:
        address = address_service.normalize_address(p.get("address"))
        delivery_time = str(p.get("deliveryTime") or "尽快送达").strip()[:30] or "尽快送达"
        if not is_valid_slot(store, "delivery", delivery_time, ts):
            raise AppError("请选择有效的配送时段")
    else:
        contact = _normalize_contact(p.get("contact"))
        pickup_time = str(p.get("pickupTime") or "").strip()[:30]
        if not pickup_time:
            raise AppError("请选择取餐时间")
        if not is_valid_slot(store, "pickup", pickup_time, ts):
            raise AppError("请选择有效的取餐时段")

    remark = str("" if p.get("remark") is None else p.get("remark")).strip()[:100]
    estimate_minutes = store["pickupEstimateMinutes"] if delivery_type == DELIVERY_TYPE["PICKUP"] else store["deliveryEstimateMinutes"]

    lock_key = "lock:stock:" + store["id"]
    if not cache.acquire_lock(lock_key, 8):
        raise AppError("下单人数较多，请稍后重试", 429)
    try:
        stock = stock_service.stock_map(db, store["id"])
        sale = stock_service.on_sale_map(db, store["id"])
        dishes = catalog_service.dish_map(db)
        cart = cart_util.cart_from_raw(raw_cart, stock, dishes)
        if not cart:
            raise AppError("购物车为空，请先选择菜品")
        for it in cart:
            if sale.get(it["dishId"]) is False:
                dish = dishes.get(it["dishId"])
                raise AppError("商品「" + ((dish or {}).get("name") or it["dishId"]) + "」已下架")

        rules = catalog_service.get_rules(db)
        base_amounts = pricing.calc_order_amounts(cart, delivery_type, rules=rules)
        if not base_amounts["canCheckout"]:
            if base_amounts["minOrderShortfall"] > 0:
                raise AppError(
                    "外卖配送满 "
                    + format_yuan_number(rules["minOrderAmount"])
                    + " 元起送，还差 "
                    + format_yuan_number(base_amounts["minOrderShortfall"])
                    + " 元"
                )
            raise AppError("购物车为空，请先选择菜品")

        coupon = None
        if p.get("couponId"):
            coupon = coupon_service.validate_for_use(db, user.id, str(p.get("couponId")), base_amounts["goodsAmount"], cart)

        amounts = pricing.calc_order_amounts(cart, delivery_type, coupon, rules=rules)
        order = {
            "orderNo": gen_order_no(ts, db),
            "userId": user.id,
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
            "payDeadline": ts + rules["payTimeoutMinutes"] * 60 * 1000,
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
        stock_service.deduct(db, store["id"], cart)
        _save(db, order)
        if coupon:
            coupon_service.mark_used(db, user.id, coupon["id"], order["orderNo"], ts)
        return _present(order)
    finally:
        cache.release_lock(lock_key)


def _load_owned(db: Session, order_no: str, user_id: str | None, merchant: bool = False) -> tuple[Order, dict]:
    refresh_expired(db)
    row = db.get(Order, order_no)
    if not row:
        raise AppError("订单不存在", 404)
    if not merchant and user_id and row.user_id != user_id:
        raise AppError("订单不存在", 404)
    payload = order_to_dict(row)
    payload["status"] = row.status
    return row, payload


async def pay_order(
    db: Session,
    user: User,
    order_no: str,
    now=None,
    pay_time=None,
    channel: str | None = None,
    simulate_fail: bool = False,
) -> dict:
    ts = now_ms(now)
    row, order = _load_owned(db, order_no, user.id)
    if order["status"] in (
        ORDER_STATUS["PENDING_ACCEPT"],
        ORDER_STATUS["MAKING"],
        ORDER_STATUS["WAITING_PICKUP"],
        ORDER_STATUS["DELIVERING"],
        ORDER_STATUS["COMPLETED"],
        "PAID",
    ):
        return _present(order)
    if order["status"] == ORDER_STATUS["CANCELLED"]:
        raise AppError("订单已取消，无法支付")
    if order["status"] == ORDER_STATUS["CLOSED"]:
        raise AppError("订单已取消，请重新下单")
    if order["status"] != ORDER_STATUS["PENDING_PAY"]:
        raise AppError("当前订单状态不可支付")

    idem_key = "pay:" + order_no
    cached = cache.get(idem_key)
    if cached == "pending":
        raise AppError("支付处理中，请勿重复提交", 409)
    cache.set(idem_key, "pending", 30)

    try:
        result = await payment.pay(order, channel, simulate_fail=simulate_fail)
        if result.get("pending"):
            pay_row = Payment(
                id="pay" + order_no,
                order_no=order_no,
                user_id=user.id,
                channel=result.get("channel") or "wechat",
                amount=int(order.get("totalAmount") or 0),
                status="pending",
                idempotency_key=idem_key + ":" + str(ts),
                created_at=ts,
            )
            db.merge(pay_row)
            db.flush()
            presented = _present(order)
            presented["payParams"] = {"prepayId": result.get("prepayId"), "pending": True}
            cache.delete(idem_key)
            return presented
        if not result or not result.get("success"):
            cache.delete(idem_key)
            raise AppError((result or {}).get("message") or "支付失败，请重试")
        if int(result.get("amount") or order.get("totalAmount") or 0) != int(order.get("totalAmount") or 0):
            cache.delete(idem_key)
            raise AppError("支付金额与订单不一致")

        pay_ts = now_ms(pay_time) if pay_time is not None else (ts if now is not None else now_ms())
        db.refresh(row)
        latest = order_to_dict(row)
        latest["status"] = row.status
        if latest["status"] != ORDER_STATUS["PENDING_PAY"]:
            cache.delete(idem_key)
            raise AppError("支付期间订单状态已变更（" + STATUS_TEXT.get(latest["status"], latest["status"]) + "），未完成支付")
        paid = dict(
            latest,
            status=ORDER_STATUS["PENDING_ACCEPT"],
            paidAt=pay_ts,
            payChannel=result.get("channel") or "wechat",
            transactionId=result.get("transactionId") or "",
            updatedAt=pay_ts,
        )
        if paid.get("deliveryType") == DELIVERY_TYPE["PICKUP"] and not paid.get("pickupCode"):
            paid["pickupCode"] = _gen_pickup_code(db)
        _save(db, paid)
        db.merge(
            Payment(
                id="pay" + order_no,
                order_no=order_no,
                user_id=user.id,
                channel=paid["payChannel"],
                amount=int(paid.get("totalAmount") or 0),
                status="paid",
                transaction_id=paid["transactionId"],
                idempotency_key=idem_key,
                created_at=ts,
                paid_at=pay_ts,
            )
        )
        cache.set(idem_key, "paid", 3600)
        return _present(paid)
    except Exception:
        if cache.get(idem_key) == "pending":
            cache.delete(idem_key)
        raise


def apply_paid_notify(db: Session, order_no: str, amount: int, transaction_id: str) -> dict:
    row, order = _load_owned(db, order_no, None, merchant=True)
    if order["status"] != ORDER_STATUS["PENDING_PAY"]:
        return _present(order)
    if int(amount) != int(order.get("totalAmount") or 0):
        raise AppError("支付金额与订单不一致")
    ts = now_ms()
    paid = dict(
        order,
        status=ORDER_STATUS["PENDING_ACCEPT"],
        paidAt=ts,
        payChannel="wechat",
        transactionId=transaction_id,
        updatedAt=ts,
    )
    if paid.get("deliveryType") == DELIVERY_TYPE["PICKUP"] and not paid.get("pickupCode"):
        paid["pickupCode"] = _gen_pickup_code(db)
    _save(db, paid)
    return _present(paid)


async def _refund_if_needed(order: dict) -> dict:
    if order.get("paidAt") or order.get("refundStatus") == "refunded":
        return await payment.refund(order)
    return {"success": True}


def cancel_order(db: Session, user: User, order_no: str, now=None, reason=None) -> dict:
    ts = now_ms(now)
    cancel_reason = str(reason or "").strip()[:50] or "用户取消"
    cancellable = (
        ORDER_STATUS["PENDING_PAY"],
        ORDER_STATUS["PENDING_ACCEPT"],
        ORDER_STATUS["MAKING"],
        ORDER_STATUS["WAITING_PICKUP"],
        "PAID",
    )
    row, order = _load_owned(db, order_no, user.id)
    if order["status"] == ORDER_STATUS["CANCELLED"]:
        return _present(order)
    if order["status"] == ORDER_STATUS["CLOSED"]:
        raise AppError("订单已取消")
    if order["status"] == ORDER_STATUS["COMPLETED"]:
        raise AppError("订单已完成，无法取消")
    if order["status"] not in cancellable:
        raise AppError("当前订单状态无法取消，请联系商家")

    was_paid = order["status"] != ORDER_STATUS["PENDING_PAY"] or bool(order.get("paidAt"))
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
    coupon_service.release_for_order(db, row.user_id, order_no)
    stock_service.restore(db, row.store_id, nxt)
    _save(db, nxt)
    return _present(nxt)


def reject_order(db: Session, order_no: str, reason, now=None) -> dict:
    ts = now_ms(now)
    text = str(reason or "").strip()[:50]
    if not text:
        raise AppError("请填写拒单原因")
    row, order = _load_owned(db, order_no, None, merchant=True)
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
    coupon_service.release_for_order(db, row.user_id, order_no)
    stock_service.restore(db, row.store_id, nxt)
    _save(db, nxt)
    return _present(nxt)


def transition_order(db: Session, order_no: str, to_status: str, now=None, reason=None) -> dict:
    ts = now_ms(now)
    row, order = _load_owned(db, order_no, None, merchant=True)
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
            "订单状态不可由「" + status_text(order) + "」变更为「" + STATUS_TEXT.get(to_status, to_status) + "」"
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
        changes.update({"cancelledAt": ts, "cancelledBy": "merchant", "cancelReason": text})
        if order["status"] == ORDER_STATUS["PENDING_ACCEPT"]:
            changes.update({"refundStatus": "refunded", "refundedAt": ts})
    elif to_status == ORDER_STATUS["CLOSED"]:
        changes["closedAt"] = ts

    nxt = dict(order, **changes)
    if to_status in (ORDER_STATUS["CANCELLED"], ORDER_STATUS["CLOSED"]):
        coupon_service.release_for_order(db, row.user_id, order_no)
        stock_service.restore(db, row.store_id, nxt)
    _save(db, nxt)
    return _present(nxt)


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


def review_order(db: Session, user: User, order_no: str, params: dict | None, now=None) -> dict:
    p = params if isinstance(params, dict) else {}
    ts = now_ms(now)
    rating = _score(p.get("rating"), "总体评分", required=True)
    taste = _score(p.get("taste"), "口味评分", default=rating)
    packaging = _score(p.get("packaging"), "包装评分", default=rating)
    service = _score(p.get("service"), "服务评分", default=rating)
    content = str(p.get("content") or "").strip()[:300]
    raw_images = p.get("images") if isinstance(p.get("images"), list) else []
    images = [str(i) for i in raw_images if isinstance(i, str) and i.strip()][:3]

    row, order = _load_owned(db, order_no, user.id)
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
    _save(db, nxt)
    return _present(nxt)


def apply_after_sale(db: Session, user: User, order_no: str, params: dict | None, now=None) -> dict:
    p = params if isinstance(params, dict) else {}
    ts = now_ms(now)
    sale_type = str(p.get("type") or "仅退款").strip()[:20]
    reason = str(p.get("reason") or "").strip()[:200]
    if not reason:
        raise AppError("请填写售后原因")
    row, order = _load_owned(db, order_no, user.id)
    if order.get("status") != ORDER_STATUS["COMPLETED"]:
        raise AppError("订单完成后才能申请售后")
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
    _save(db, nxt)
    return _present(nxt)


def list_after_sales(db: Session) -> list:
    items = []
    for row in db.query(Order).order_by(Order.created_at.desc()).all():
        payload = order_to_dict(row)
        sale = payload.get("afterSale")
        if sale:
            items.append({"orderNo": row.order_no, "userId": row.user_id, "storeId": row.store_id, **sale})
    return items


def review_after_sale(db: Session, sale_id: str, decision: str, note: str | None = None) -> dict:
    if decision not in ("approved", "rejected"):
        raise AppError("请选择同意或拒绝")
    for row in db.query(Order).all():
        payload = order_to_dict(row)
        sale = payload.get("afterSale") or {}
        if sale.get("id") != sale_id:
            continue
        if sale.get("status") != "pending":
            raise AppError("该售后已处理")
        ts = now_ms()
        sale = dict(sale)
        sale["status"] = decision
        sale["progressText"] = "已同意" if decision == "approved" else "已拒绝"
        sale["reviewedAt"] = ts
        sale["note"] = str(note or "").strip()[:200]
        if decision == "approved" and payload.get("paidAt"):
            payload["refundStatus"] = "refunded"
            payload["refundedAt"] = ts
        payload["afterSale"] = sale
        payload["updatedAt"] = ts
        _save(db, payload)
        return {"orderNo": row.order_no, **sale}
    raise AppError("售后单不存在", 404)


def close_expired_job(db: Session) -> int:
    before = db.query(Order).filter(Order.status == ORDER_STATUS["PENDING_PAY"]).count()
    refresh_expired(db)
    after = db.query(Order).filter(Order.status == ORDER_STATUS["PENDING_PAY"]).count()
    return max(0, before - after)
