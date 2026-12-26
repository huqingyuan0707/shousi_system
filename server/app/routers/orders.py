"""订单接口：创建、列表、详情、支付、取消、拒单、履约状态流转、评价、售后。"""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Request
from pydantic import BaseModel

from ..errors import AppError
from ..services import order_service

router = APIRouter(prefix="/api/orders", tags=["orders"])

# all / pending(待付款) / awaiting(待取餐) / delivering(配送中) / active / done / closed(已取消/超时关闭)
VALID_FILTERS = {"all", "pending", "awaiting", "delivering", "active", "done", "closed"}


class CreateOrderBody(BaseModel):
    cart: Any = None
    deliveryType: Any = None
    address: Any = None
    contact: Any = None
    remark: Any = None
    couponId: Any = None
    pickupTime: Any = None
    deliveryTime: Any = None
    storeId: Any = None


class TransitionBody(BaseModel):
    toStatus: Any = None
    reason: Any = None


class PayBody(BaseModel):
    channel: Any = None
    simulateFail: Any = False


class CancelBody(BaseModel):
    reason: Any = None


class RejectBody(BaseModel):
    reason: Any = None


class ReviewBody(BaseModel):
    rating: Any = None
    taste: Any = None
    packaging: Any = None
    service: Any = None
    content: Any = None
    images: Any = None
    anonymous: Any = False


class AfterSaleBody(BaseModel):
    type: Any = None
    reason: Any = None


@router.post("")
def create_order(request: Request, body: CreateOrderBody):
    return order_service.create_order(
        request.app.state.db,
        {
            "cart": body.cart,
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
def list_orders(request: Request, status: str = "all"):
    filter_id = status if status in VALID_FILTERS else "all"
    return {"orders": order_service.list_orders(request.app.state.db, filter_id=filter_id)}


@router.get("/{order_no}")
def get_order(request: Request, order_no: str):
    order = order_service.get_order(request.app.state.db, order_no)
    if not order:
        raise AppError("订单不存在", 404)
    return order


@router.post("/{order_no}/pay")
async def pay_order(request: Request, order_no: str, body: PayBody | None = None):
    channel = body.channel if body else None
    simulate_fail = bool(body.simulateFail) if body else False
    return await order_service.pay_order(
        request.app.state.db, order_no, channel=channel, simulate_fail=simulate_fail
    )


@router.post("/{order_no}/cancel")
def cancel_order(request: Request, order_no: str, body: CancelBody | None = None):
    reason = body.reason if body else None
    return order_service.cancel_order(request.app.state.db, order_no, reason=reason)


@router.post("/{order_no}/reject")
def reject_order(request: Request, order_no: str, body: RejectBody):
    return order_service.reject_order(request.app.state.db, order_no, body.reason)


@router.post("/{order_no}/transition")
def transition_order(request: Request, order_no: str, body: TransitionBody):
    return order_service.transition_order(
        request.app.state.db, order_no, body.toStatus, reason=body.reason
    )


@router.post("/{order_no}/review")
def review_order(request: Request, order_no: str, body: ReviewBody):
    return order_service.review_order(
        request.app.state.db,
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
def apply_after_sale(request: Request, order_no: str, body: AfterSaleBody):
    return order_service.apply_after_sale(
        request.app.state.db,
        order_no,
        {"type": body.type, "reason": body.reason},
    )