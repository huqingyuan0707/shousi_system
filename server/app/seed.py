"""初始化演示用户、商家账号、按门店库存与优惠券钱包。"""
from __future__ import annotations

from sqlalchemy.orm import Session

from .auth import DEMO_USER_ID, ensure_demo_user
from .clock import now_ms
from .config import STORES
from .data import COUPONS, DISHES
from .models import CouponWallet, StoreStock, User

MERCHANT_ID = "u_merchant"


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
    for coupon in COUPONS:
        if coupon["id"] in owned:
            continue
        db.add(CouponWallet(user_id=user_id, coupon_id=coupon["id"], used=False))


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
    seed_store_stock(db)
    seed_coupon_wallet(db, demo.id)
    db.commit()
