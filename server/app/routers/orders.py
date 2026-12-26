"""订单接口：创建、列表、详情、支付、取消、评价、售后。商家流转见 admin 路由。"""
from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..auth import current_merchant, current_user, get_db_session
from ..errors import AppError
from ..models import User
from ..services import order_service

router = APIRouter(prefix="/api/orders", tags=["orders"])

VALID_FILTERS = {"all", "pending", "awaiting", "delivering", "active", "done", "closed"}


class CartItem(BaseModel):
    dishId: str | None = None
    selections: list | None = None
    qty: int | None = None
    unitPrice: int | None = None
    name: str | None = None
    specText: str | None = None


class CreateOrderBody(BaseModel):
    cart: list[CartItem] | list | None = None
    deliveryType: str | None = None
    address: dict | None = None
    contact: dict | None = None
    remark: str | None = None
    couponId: str | None = None
    pickupTime: str | None = None
    deliveryTime: str | None = None
    storeId: str | None = None
    totalAmount: int | None = None
    goodsAmount: int | None = None


class TransitionBody(BaseModel):
    toStatus: str | None = None
    reason: str | None = None


class PayBody(BaseModel):
    channel: str | None = None
    simulateFail: bool = False


class CancelBody(BaseModel):
    reason: str | None = None


class RejectBody(BaseModel):
    reason: str | None = None


class ReviewBody(BaseModel):
    rating: int | None = None
    taste: int | None = None
    packaging: int | None = None
    service: int | None = None
    content: str | None = None
    images: list[str] | None = None
    anonymous: bool = False


class AfterSaleBody(BaseModel):
    type: str | None = None
    reason: str | None = None


def _cart_raw(cart) -> list:
    if not cart:
        return []
    result = []
    for item in cart:
        if isinstance(item, CartItem):
            result.append(item.model_dump())
        elif isinstance(item, dict):
            result.append(item)
        else:
            result.append({})
    return result


@router.post("")
def create_order(body: CreateOrderBody, db: Session = Depends(get_db_session), user: User = Depends(current_user)):
    return order_service.create_order(
        db,
        user,
        {
            "cart": _cart_raw(body.cart),
            "deliveryType": body.deliveryType,
            "address": body.address,
            "contact": body.contact,
            "remark": body.remark,
            "couponId": body.couponId,
            "pickupTime": body.pickupTime,
            "deliveryTime": body.deliveryTime,
            "storeId": body.storeId,
        },
    )


@router.get("")
def list_orders(
    status: str = "all",
    page: int | None = Query(default=None),
    pageSize: int = Query(default=10),
    db: Session = Depends(get_db_session),
    user: User = Depends(current_user),
):
    filter_id = status if status in VALID_FILTERS else "all"
    return order_service.list_orders(db, user.id, filter_id=filter_id, page=page, page_size=pageSize)


@router.get("/{order_no}")
def get_order(order_no: str, db: Session = Depends(get_db_session), user: User = Depends(current_user)):
    order = order_service.get_order(db, order_no, user_id=user.id, merchant=user.role == "merchant")
    if not order:
        raise AppError("订单不存在", 404)
    return order


@router.post("/{order_no}/pay")
async def pay_order(
    order_no: str,
    body: PayBody | None = None,
    db: Session = Depends(get_db_session),
    user: User = Depends(current_user),
):
    channel = body.channel if body else None
    simulate_fail = bool(body.simulateFail) if body else False
    return await order_service.pay_order(db, user, order_no, channel=channel, simulate_fail=simulate_fail)


@router.post("/{order_no}/cancel")
def cancel_order(
    order_no: str,
    body: CancelBody | None = None,
    db: Session = Depends(get_db_session),
    user: User = Depends(current_user),
):
    reason = body.reason if body else None
    return order_service.cancel_order(db, user, order_no, reason=reason)


@router.post("/{order_no}/reject")
def reject_order(
    order_no: str,
    body: RejectBody,
    db: Session = Depends(get_db_session),
    _merchant: User = Depends(current_merchant),
):
    return order_service.reject_order(db, order_no, body.reason)


@router.post("/{order_no}/transition")
def transition_order(
    order_no: str,
    body: TransitionBody,
    db: Session = Depends(get_db_session),
    _merchant: User = Depends(current_merchant),
):
    return order_service.transition_order(db, order_no, body.toStatus, reason=body.reason)


@router.post("/{order_no}/review")
def review_order(
    order_no: str,
    body: ReviewBody,
    db: Session = Depends(get_db_session),
    user: User = Depends(current_user),
):
    return order_service.review_order(
        db,
        user,
        order_no,
        {
            "rating": body.rating,
            "taste": body.taste,
            "packaging": body.packaging,
            "service": body.service,
            "content": body.content,
            "images": body.images,
            "anonymous": body.anonymous,
        },
    )


@router.post("/{order_no}/after-sale")
def apply_after_sale(
    order_no: str,
    body: AfterSaleBody,
    db: Session = Depends(get_db_session),
    user: User = Depends(current_user),
):
    return order_service.apply_after_sale(db, user, order_no, {"type": body.type, "reason": body.reason})
