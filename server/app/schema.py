"""把旧 JSON payload 回填到独立字段，并给已有库补列。"""
from __future__ import annotations

from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session

from .models import Dish, Order

DISH_COLUMNS = {
    "name": "VARCHAR(80) NOT NULL DEFAULT ''",
    "image": "VARCHAR(200) NOT NULL DEFAULT ''",
    "price_unit": "VARCHAR(20) NOT NULL DEFAULT ''",
    "`desc`": "VARCHAR(200) NOT NULL DEFAULT ''",
    "detail_desc": "VARCHAR(400) NOT NULL DEFAULT ''",
    "sales": "INTEGER NOT NULL DEFAULT 0",
    "rating": "VARCHAR(8) NOT NULL DEFAULT ''",
    "badge": "VARCHAR(20) NOT NULL DEFAULT ''",
    "tags": "JSON NULL",
    "spec_groups": "JSON NULL",
    "ingredients": "VARCHAR(200) NOT NULL DEFAULT ''",
    "stock": "INTEGER NOT NULL DEFAULT 0",
    "on_sale": "BOOLEAN NOT NULL DEFAULT 1",
}

ORDER_COLUMNS = {
    "delivery_type": "VARCHAR(20) NOT NULL DEFAULT 'delivery'",
    "store_name": "VARCHAR(80) NOT NULL DEFAULT ''",
    "item_count": "INTEGER NOT NULL DEFAULT 0",
    "goods_amount": "INTEGER NOT NULL DEFAULT 0",
    "packing_fee": "INTEGER NOT NULL DEFAULT 0",
    "delivery_fee": "INTEGER NOT NULL DEFAULT 0",
    "coupon_id": "VARCHAR(40) NULL",
    "coupon_title": "VARCHAR(40) NULL",
    "coupon_discount": "INTEGER NOT NULL DEFAULT 0",
    "total_amount": "INTEGER NOT NULL DEFAULT 0",
    "pickup_code": "VARCHAR(8) NULL",
    "pickup_time": "VARCHAR(40) NULL",
    "delivery_time": "VARCHAR(40) NULL",
    "remark": "VARCHAR(100) NOT NULL DEFAULT ''",
    "estimated_at": "BIGINT NULL",
    "paid_at": "BIGINT NULL",
    "accepted_at": "BIGINT NULL",
    "pickup_ready_at": "BIGINT NULL",
    "delivering_at": "BIGINT NULL",
    "completed_at": "BIGINT NULL",
    "cancelled_at": "BIGINT NULL",
    "closed_at": "BIGINT NULL",
    "refunded_at": "BIGINT NULL",
    "updated_at": "BIGINT NULL",
    "pay_channel": "VARCHAR(20) NULL",
    "transaction_id": "VARCHAR(64) NULL",
    "cancel_reason": "VARCHAR(50) NULL",
    "cancelled_by": "VARCHAR(20) NULL",
    "refund_status": "VARCHAR(20) NOT NULL DEFAULT 'none'",
    "reviewed": "BOOLEAN NOT NULL DEFAULT 0",
    "items": "JSON NULL",
    "address": "JSON NULL",
    "contact": "JSON NULL",
    "pickup_store": "JSON NULL",
    "review": "JSON NULL",
    "after_sale": "JSON NULL",
}


def _existing_columns(engine: Engine, table: str) -> set[str]:
    inspector = inspect(engine)
    if table not in inspector.get_table_names():
        return set()
    return {col["name"] for col in inspector.get_columns(table)}


def _add_missing_columns(engine: Engine, table: str, columns: dict[str, str]) -> None:
    existing = _existing_columns(engine, table)
    if not existing:
        return
    with engine.begin() as conn:
        for name, ddl in columns.items():
            bare = name.strip("`")
            if bare in existing:
                continue
            conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} {ddl}"))


def _relax_payload_nullability(engine: Engine, table: str) -> None:
    if "payload" not in _existing_columns(engine, table):
        return
    if engine.dialect.name != "mysql":
        return
    with engine.begin() as conn:
        conn.execute(text(f"ALTER TABLE {table} MODIFY payload JSON NULL"))


def apply_dish_fields(row: Dish, dish: dict) -> None:
    row.category_id = dish.get("categoryId") or row.category_id
    row.name = dish.get("name") or ""
    row.image = dish.get("image") or ""
    row.price = int(dish.get("price") or 0)
    row.price_unit = dish.get("priceUnit") or ""
    row.desc = dish.get("desc") or ""
    row.detail_desc = dish.get("detailDesc") or ""
    row.sales = int(dish.get("sales") or 0)
    row.rating = str(dish.get("rating") or "")
    row.badge = dish.get("badge") or ""
    row.tags = list(dish.get("tags") or [])
    row.spec_groups = list(dish.get("specGroups") or [])
    row.ingredients = dish.get("ingredients") or ""
    row.stock = int(dish.get("stock") or 0)
    row.on_sale = bool(dish.get("onSale", True))
    row.payload = None


def dish_to_dict(row: Dish) -> dict:
    payload = dict(row.payload or {})
    if row.name or not payload:
        return {
            "id": row.id,
            "categoryId": row.category_id,
            "name": row.name or "",
            "image": row.image or "",
            "price": int(row.price or 0),
            "priceUnit": row.price_unit or "",
            "desc": row.desc or "",
            "detailDesc": row.detail_desc or "",
            "sales": int(row.sales or 0),
            "rating": row.rating or "",
            "badge": row.badge or "",
            "tags": list(row.tags or []),
            "specGroups": list(row.spec_groups or []),
            "ingredients": row.ingredients or "",
            "stock": int(row.stock or 0),
            "onSale": bool(row.on_sale),
        }
    payload.setdefault("id", row.id)
    payload.setdefault("categoryId", row.category_id)
    payload.setdefault("price", row.price)
    return payload


def apply_order_fields(row: Order, order: dict) -> None:
    row.user_id = order.get("userId") or row.user_id
    row.store_id = order.get("storeId") or row.store_id
    row.status = order.get("status") or row.status
    row.created_at = int(order.get("createdAt") or row.created_at or 0)
    row.pay_deadline = int(order.get("payDeadline") or 0)
    row.delivery_type = order.get("deliveryType") or "delivery"
    row.store_name = order.get("storeName") or ""
    row.item_count = int(order.get("count") or 0)
    row.goods_amount = int(order.get("goodsAmount") or 0)
    row.packing_fee = int(order.get("packingFee") or 0)
    row.delivery_fee = int(order.get("deliveryFee") or 0)
    row.coupon_id = order.get("couponId")
    row.coupon_title = order.get("couponTitle")
    row.coupon_discount = int(order.get("couponDiscount") or 0)
    row.total_amount = int(order.get("totalAmount") or 0)
    row.pickup_code = order.get("pickupCode")
    row.pickup_time = order.get("pickupTime")
    row.delivery_time = order.get("deliveryTime")
    row.remark = order.get("remark") or ""
    row.estimated_at = order.get("estimatedAt")
    row.paid_at = order.get("paidAt")
    row.accepted_at = order.get("acceptedAt")
    row.pickup_ready_at = order.get("pickupReadyAt")
    row.delivering_at = order.get("deliveringAt")
    row.completed_at = order.get("completedAt")
    row.cancelled_at = order.get("cancelledAt")
    row.closed_at = order.get("closedAt")
    row.refunded_at = order.get("refundedAt")
    row.updated_at = order.get("updatedAt")
    row.pay_channel = order.get("payChannel")
    row.transaction_id = order.get("transactionId")
    row.cancel_reason = order.get("cancelReason")
    row.cancelled_by = order.get("cancelledBy")
    row.refund_status = order.get("refundStatus") or "none"
    row.reviewed = bool(order.get("reviewed"))
    row.items = list(order.get("items") or [])
    row.address = order.get("address")
    row.contact = order.get("contact")
    row.pickup_store = order.get("pickupStore")
    row.review = order.get("review")
    row.after_sale = order.get("afterSale")
    row.payload = None


def order_to_dict(row: Order) -> dict:
    payload = dict(row.payload or {})
    if row.items is not None or not payload:
        return {
            "orderNo": row.order_no,
            "userId": row.user_id,
            "status": row.status,
            "deliveryType": row.delivery_type or "delivery",
            "storeId": row.store_id,
            "storeName": row.store_name or "",
            "items": list(row.items or []),
            "count": int(row.item_count or 0),
            "goodsAmount": int(row.goods_amount or 0),
            "packingFee": int(row.packing_fee or 0),
            "deliveryFee": int(row.delivery_fee or 0),
            "couponId": row.coupon_id,
            "couponTitle": row.coupon_title,
            "couponDiscount": int(row.coupon_discount or 0),
            "totalAmount": int(row.total_amount or 0),
            "address": row.address,
            "contact": row.contact,
            "pickupStore": row.pickup_store,
            "pickupCode": row.pickup_code,
            "pickupTime": row.pickup_time,
            "deliveryTime": row.delivery_time,
            "remark": row.remark or "",
            "createdAt": row.created_at,
            "estimatedAt": row.estimated_at,
            "payDeadline": row.pay_deadline,
            "paidAt": row.paid_at,
            "acceptedAt": row.accepted_at,
            "pickupReadyAt": row.pickup_ready_at,
            "deliveringAt": row.delivering_at,
            "completedAt": row.completed_at,
            "cancelledAt": row.cancelled_at,
            "closedAt": row.closed_at,
            "refundedAt": row.refunded_at,
            "payChannel": row.pay_channel,
            "transactionId": row.transaction_id,
            "cancelReason": row.cancel_reason,
            "cancelledBy": row.cancelled_by,
            "refundStatus": row.refund_status or "none",
            "reviewed": bool(row.reviewed),
            "review": row.review,
            "afterSale": row.after_sale,
            "updatedAt": row.updated_at,
        }
    payload["status"] = row.status
    payload["payDeadline"] = row.pay_deadline
    payload["orderNo"] = row.order_no
    payload["userId"] = row.user_id
    payload["storeId"] = row.store_id
    payload["createdAt"] = row.created_at
    return payload


def backfill(db: Session) -> None:
    for row in db.query(Dish).all():
        if row.name:
            continue
        payload = dict(row.payload or {})
        if payload:
            apply_dish_fields(row, payload)
    for row in db.query(Order).all():
        if row.items is not None:
            continue
        payload = dict(row.payload or {})
        if payload:
            apply_order_fields(row, payload)
    db.commit()


def ensure_schema(engine: Engine, db: Session) -> None:
    _add_missing_columns(engine, "dishes", DISH_COLUMNS)
    _add_missing_columns(engine, "orders", ORDER_COLUMNS)
    _relax_payload_nullability(engine, "dishes")
    _relax_payload_nullability(engine, "orders")
    backfill(db)
