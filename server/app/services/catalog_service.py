"""从 MySQL 读取分类、菜品、优惠券与门店。运行期不再直接使用内存菜单。"""
from __future__ import annotations

import copy

from sqlalchemy.orm import Session

from ..config import RULES
from ..models import Category, Coupon, Dish, ShopConfig, Store
from ..schema import dish_to_dict


def list_categories(db: Session) -> list[dict]:
    rows = db.query(Category).order_by(Category.sort_order.asc(), Category.id.asc()).all()
    return [{"id": r.id, "name": r.name} for r in rows]


def list_dishes(db: Session) -> list[dict]:
    rows = db.query(Dish).order_by(Dish.sort_order.asc(), Dish.id.asc()).all()
    return [dish_to_dict(r) for r in rows]


def dish_map(db: Session) -> dict[str, dict]:
    return {d["id"]: d for d in list_dishes(db) if d.get("id")}


def get_dish(db: Session, dish_id: str | None) -> dict | None:
    if not dish_id:
        return None
    row = db.get(Dish, dish_id)
    return dish_to_dict(row) if row else None


def list_coupons(db: Session) -> list[dict]:
    rows = db.query(Coupon).order_by(Coupon.id.asc()).all()
    items = [copy.deepcopy(r.payload or {}) for r in rows]
    items.sort(key=lambda c: {"c128": 0, "c68": 1, "c100": 2}.get(c.get("id"), 9))
    return items


def get_coupon(db: Session, coupon_id: str | None) -> dict | None:
    if not coupon_id:
        return None
    row = db.get(Coupon, coupon_id)
    return copy.deepcopy(row.payload) if row and row.payload else None


def list_stores(db: Session) -> list[dict]:
    rows = db.query(Store).order_by(Store.sort_order.asc(), Store.id.asc()).all()
    return [copy.deepcopy(r.payload or {}) for r in rows]


def get_store(db: Session, store_id: str | None = None) -> dict | None:
    stores = list_stores(db)
    if not stores:
        return None
    if not store_id:
        return stores[0]
    return next((s for s in stores if s.get("id") == store_id), None)


def get_rules(db: Session) -> dict:
    row = db.get(ShopConfig, "rules")
    if row and row.payload:
        return copy.deepcopy(row.payload)
    return dict(RULES)
