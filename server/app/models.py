"""SQLAlchemy 模型：用户、地址、门店库存、优惠券钱包、收藏、订单、支付单、菜单与规则。"""
from __future__ import annotations

from sqlalchemy import BigInteger, Boolean, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column
from sqlalchemy.types import JSON


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    openid: Mapped[str | None] = mapped_column(String(64), unique=True, nullable=True)
    nickname: Mapped[str] = mapped_column(String(20), default="食客")
    avatar: Mapped[str] = mapped_column(String(200), default="食")
    member_level: Mapped[str] = mapped_column(String(20), default="黄金会员")
    points: Mapped[int] = mapped_column(Integer, default=320)
    role: Mapped[str] = mapped_column(String(20), default="user")
    created_at: Mapped[int] = mapped_column(BigInteger, default=0)


class Address(Base):
    __tablename__ = "addresses"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(40), index=True)
    name: Mapped[str] = mapped_column(String(40))
    phone: Mapped[str] = mapped_column(String(20))
    detail: Mapped[str] = mapped_column(String(200))
    is_default: Mapped[bool] = mapped_column(Boolean, default=False)


class StoreStock(Base):
    __tablename__ = "store_stock"
    __table_args__ = (UniqueConstraint("store_id", "dish_id", name="uq_store_dish"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    store_id: Mapped[str] = mapped_column(String(40), index=True)
    dish_id: Mapped[str] = mapped_column(String(40), index=True)
    remaining: Mapped[int] = mapped_column(Integer, default=0)
    on_sale: Mapped[bool] = mapped_column(Boolean, default=True)


class CouponWallet(Base):
    __tablename__ = "coupon_wallet"
    __table_args__ = (UniqueConstraint("user_id", "coupon_id", name="uq_user_coupon"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(String(40), index=True)
    coupon_id: Mapped[str] = mapped_column(String(40))
    used: Mapped[bool] = mapped_column(Boolean, default=False)
    order_no: Mapped[str | None] = mapped_column(String(32), nullable=True)
    used_at: Mapped[int | None] = mapped_column(BigInteger, nullable=True)


class Favorite(Base):
    __tablename__ = "favorites"
    __table_args__ = (UniqueConstraint("user_id", "dish_id", name="uq_user_fav"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(String(40), index=True)
    dish_id: Mapped[str] = mapped_column(String(40))


class Order(Base):
    __tablename__ = "orders"

    order_no: Mapped[str] = mapped_column(String(32), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(40), index=True)
    store_id: Mapped[str] = mapped_column(String(40), index=True)
    status: Mapped[str] = mapped_column(String(32), index=True)
    created_at: Mapped[int] = mapped_column(BigInteger, index=True)
    pay_deadline: Mapped[int] = mapped_column(BigInteger, default=0)
    delivery_type: Mapped[str] = mapped_column(String(20), default="delivery")
    store_name: Mapped[str] = mapped_column(String(80), default="")
    item_count: Mapped[int] = mapped_column(Integer, default=0)
    goods_amount: Mapped[int] = mapped_column(Integer, default=0)
    packing_fee: Mapped[int] = mapped_column(Integer, default=0)
    delivery_fee: Mapped[int] = mapped_column(Integer, default=0)
    coupon_id: Mapped[str | None] = mapped_column(String(40), nullable=True)
    coupon_title: Mapped[str | None] = mapped_column(String(40), nullable=True)
    coupon_discount: Mapped[int] = mapped_column(Integer, default=0)
    total_amount: Mapped[int] = mapped_column(Integer, default=0)
    pickup_code: Mapped[str | None] = mapped_column(String(8), nullable=True, index=True)
    pickup_time: Mapped[str | None] = mapped_column(String(40), nullable=True)
    delivery_time: Mapped[str | None] = mapped_column(String(40), nullable=True)
    remark: Mapped[str] = mapped_column(String(100), default="")
    estimated_at: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    paid_at: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    accepted_at: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    pickup_ready_at: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    delivering_at: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    completed_at: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    cancelled_at: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    closed_at: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    refunded_at: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    updated_at: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    pay_channel: Mapped[str | None] = mapped_column(String(20), nullable=True)
    transaction_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    cancel_reason: Mapped[str | None] = mapped_column(String(50), nullable=True)
    cancelled_by: Mapped[str | None] = mapped_column(String(20), nullable=True)
    refund_status: Mapped[str] = mapped_column(String(20), default="none")
    reviewed: Mapped[bool] = mapped_column(Boolean, default=False)
    items: Mapped[list | None] = mapped_column(JSON, nullable=True)
    address: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    contact: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    pickup_store: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    review: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    after_sale: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    payload: Mapped[dict | None] = mapped_column(JSON, nullable=True)


class Payment(Base):
    __tablename__ = "payments"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    order_no: Mapped[str] = mapped_column(String(32), index=True)
    user_id: Mapped[str] = mapped_column(String(40), index=True)
    channel: Mapped[str] = mapped_column(String(20), default="wechat")
    amount: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(20), default="pending")
    transaction_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    idempotency_key: Mapped[str] = mapped_column(String(64), unique=True)
    created_at: Mapped[int] = mapped_column(BigInteger, default=0)
    paid_at: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    raw: Mapped[str | None] = mapped_column(Text, nullable=True)


class Category(Base):
    __tablename__ = "categories"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    name: Mapped[str] = mapped_column(String(40))
    sort_order: Mapped[int] = mapped_column(Integer, default=0)


class Dish(Base):
    __tablename__ = "dishes"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    category_id: Mapped[str] = mapped_column(String(40), index=True)
    name: Mapped[str] = mapped_column(String(80), default="")
    image: Mapped[str] = mapped_column(String(200), default="")
    price: Mapped[int] = mapped_column(Integer, default=0)
    price_unit: Mapped[str] = mapped_column(String(20), default="")
    desc: Mapped[str] = mapped_column(String(200), default="")
    detail_desc: Mapped[str] = mapped_column(String(400), default="")
    sales: Mapped[int] = mapped_column(Integer, default=0)
    rating: Mapped[str] = mapped_column(String(8), default="")
    badge: Mapped[str] = mapped_column(String(20), default="")
    tags: Mapped[list | None] = mapped_column(JSON, nullable=True)
    spec_groups: Mapped[list | None] = mapped_column(JSON, nullable=True)
    ingredients: Mapped[str] = mapped_column(String(200), default="")
    stock: Mapped[int] = mapped_column(Integer, default=0)
    on_sale: Mapped[bool] = mapped_column(Boolean, default=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    payload: Mapped[dict | None] = mapped_column(JSON, nullable=True)


class Coupon(Base):
    __tablename__ = "coupons"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    payload: Mapped[dict] = mapped_column(JSON)


class Store(Base):
    __tablename__ = "stores"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    payload: Mapped[dict] = mapped_column(JSON)


class ShopConfig(Base):
    __tablename__ = "shop_config"

    key: Mapped[str] = mapped_column(String(40), primary_key=True)
    payload: Mapped[dict] = mapped_column(JSON)
