"""按门店库存读写。"""
from __future__ import annotations

from sqlalchemy.orm import Session

from ..errors import AppError
from ..models import StoreStock
from . import catalog_service


def stock_map(db: Session, store_id: str) -> dict[str, int]:
    rows = db.query(StoreStock).filter(StoreStock.store_id == store_id).all()
    result = {r.dish_id: r.remaining for r in rows}
    for dish in catalog_service.list_dishes(db):
        result.setdefault(dish["id"], int(dish.get("stock") or 0))
    return result


def on_sale_map(db: Session, store_id: str) -> dict[str, bool]:
    rows = db.query(StoreStock).filter(StoreStock.store_id == store_id).all()
    result = {r.dish_id: bool(r.on_sale) for r in rows}
    for dish in catalog_service.list_dishes(db):
        result.setdefault(dish["id"], bool(dish.get("onSale", True)))
    return result


def _row(db: Session, store_id: str, dish_id: str) -> StoreStock:
    row = (
        db.query(StoreStock)
        .filter(StoreStock.store_id == store_id, StoreStock.dish_id == dish_id)
        .with_for_update()
        .one_or_none()
    )
    if row:
        return row
    dish = catalog_service.get_dish(db, dish_id)
    row = StoreStock(
        store_id=store_id,
        dish_id=dish_id,
        remaining=int((dish or {}).get("stock") or 0),
        on_sale=bool((dish or {}).get("onSale", True)),
    )
    db.add(row)
    db.flush()
    return row


def deduct(db: Session, store_id: str, cart: list) -> None:
    for it in cart:
        dish_id = it.get("dishId")
        qty = int(it.get("qty") or 0)
        row = _row(db, store_id, dish_id)
        if row.remaining < qty:
            dish = catalog_service.get_dish(db, dish_id) or {"name": dish_id}
            if row.remaining <= 0:
                raise AppError("商品「" + dish["name"] + "」已售罄")
            raise AppError("「" + dish["name"] + "」库存不足，仅剩 " + str(row.remaining) + " 份")
        row.remaining -= qty


def restore(db: Session, store_id: str, order: dict) -> None:
    for it in order.get("items") or []:
        dish_id = it.get("dishId")
        qty = int(it.get("qty") or 0)
        if not dish_id:
            continue
        row = _row(db, store_id, dish_id)
        row.remaining += qty


def set_stock(db: Session, store_id: str, dish_id: str, remaining: int | None = None, on_sale: bool | None = None) -> dict:
    if not catalog_service.get_dish(db, dish_id):
        raise AppError("菜品不存在")
    row = _row(db, store_id, dish_id)
    if remaining is not None:
        row.remaining = max(0, int(remaining))
    if on_sale is not None:
        row.on_sale = bool(on_sale)
    return {"storeId": store_id, "dishId": dish_id, "remaining": row.remaining, "onSale": row.on_sale}
