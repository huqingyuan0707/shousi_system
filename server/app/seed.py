"""初始化演示用户、商家账号、菜单目录、按门店库存与优惠券钱包。

启动时只补缺失记录，不覆盖已有菜品、库存、规则和优惠券。
需要重置演示目录时设置环境变量 SHOUSI_SEED_RESET=1。
"""
from __future__ import annotations

import os

from sqlalchemy.orm import Session

from .auth import ensure_demo_user
from .clock import now_ms
from .config import RULES, STORES
from .data import CATEGORIES, COUPONS, DISHES
from .models import Category, Coupon, CouponWallet, Dish, ShopConfig, Store, StoreStock, User
from .schema import apply_dish_fields

MERCHANT_ID = "u_merchant"


def _reset_requested() -> bool:
    return (os.environ.get("SHOUSI_SEED_RESET") or "").strip().lower() in ("1", "true", "yes", "on")


def seed_catalog(db: Session, overwrite: bool = False) -> None:
    for index, category in enumerate(CATEGORIES):
        row = db.get(Category, category["id"])
        if row and not overwrite:
            continue
        row = row or Category(id=category["id"])
        row.name = category["name"]
        row.sort_order = index
        db.add(row)
    for index, dish in enumerate(DISHES):
        row = db.get(Dish, dish["id"])
        if row and not overwrite:
            continue
        row = row or Dish(id=dish["id"])
        row.sort_order = index
        apply_dish_fields(row, dish)
        db.add(row)
    for coupon in COUPONS:
        row = db.get(Coupon, coupon["id"])
        if row and not overwrite:
            continue
        row = row or Coupon(id=coupon["id"])
        row.payload = dict(coupon)
        db.add(row)
    for index, store in enumerate(STORES):
        row = db.get(Store, store["id"])
        if row and not overwrite:
            continue
        row = row or Store(id=store["id"])
        row.sort_order = index
        row.payload = dict(store)
        db.add(row)
    rules = db.get(ShopConfig, "rules")
    if rules is None or overwrite:
        rules = rules or ShopConfig(key="rules")
        rules.payload = dict(RULES)
        db.add(rules)
    db.flush()


def seed_store_stock(db: Session) -> None:
    existing = {(r.store_id, r.dish_id) for r in db.query(StoreStock).all()}
    for store in STORES:
        for dish in DISHES:
            key = (store["id"], dish["id"])
            if key in existing:
                continue
            db.add(
                StoreStock(
                    store_id=store["id"],
                    dish_id=dish["id"],
                    remaining=int(dish.get("stock") or 0),
                    on_sale=bool(dish.get("onSale", True)),
                )
            )


def seed_coupon_wallet(db: Session, user_id: str) -> None:
    owned = {r.coupon_id for r in db.query(CouponWallet).filter(CouponWallet.user_id == user_id)}
    coupons = db.query(Coupon).all()
    coupon_ids = [c.id for c in coupons] or [c["id"] for c in COUPONS]
    for coupon_id in coupon_ids:
        if coupon_id in owned:
            continue
        db.add(CouponWallet(user_id=user_id, coupon_id=coupon_id, used=False))


def seed_merchant(db: Session) -> User:
    user = db.get(User, MERCHANT_ID)
    if user:
        return user
    user = User(
        id=MERCHANT_ID,
        openid="merchant-openid",
        nickname="店长",
        avatar="店",
        member_level="",
        points=0,
        role="merchant",
        created_at=now_ms(),
    )
    db.add(user)
    db.flush()
    return user


def seed_all(db: Session) -> None:
    demo = ensure_demo_user(db)
    seed_merchant(db)
    seed_catalog(db, overwrite=_reset_requested())
    seed_store_stock(db)
    seed_coupon_wallet(db, demo.id)
    db.commit()


if __name__ == "__main__":
    from .db import session_factory

    session = session_factory()()
    try:
        seed_all(session)
    finally:
        session.close()
