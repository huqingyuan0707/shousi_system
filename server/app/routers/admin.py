"""商家后台接口：订单看板、履约、售后审核、菜单库存。"""
from __future__ import annotations

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ..auth import current_merchant, get_db_session
from ..models import User
from ..services import catalog_service, order_service, stock_service
from .meta import enrich_dish

router = APIRouter(prefix="/api/admin", tags=["admin"])


class TransitionBody(BaseModel):
    toStatus: str
    reason: str | None = None


class RejectBody(BaseModel):
    reason: str


class AfterSaleReviewBody(BaseModel):
    decision: str
    note: str | None = None


class StockBody(BaseModel):
    storeId: str
    dishId: str
    remaining: int | None = None
    onSale: bool | None = None


class PickupBody(BaseModel):
    pickupCode: str
    storeId: str | None = None


@router.get("/stats")
def admin_stats(
    storeId: str | None = None,
    db: Session = Depends(get_db_session),
    _merchant: User = Depends(current_merchant),
):
    return order_service.admin_overview(db, storeId)


@router.get("/orders")
def admin_orders(
    status: str = "all",
    storeId: str | None = None,
    q: str | None = None,
    db: Session = Depends(get_db_session),
    _merchant: User = Depends(current_merchant),
):
    return {"orders": order_service.list_all_orders(db, filter_id=status or "all", store_id=storeId, keyword=q)}


@router.get("/orders/{order_no}")
def admin_order_detail(
    order_no: str,
    db: Session = Depends(get_db_session),
    _merchant: User = Depends(current_merchant),
):
    order = order_service.get_order(db, order_no, merchant=True)
    if not order:
        from ..errors import AppError

        raise AppError("订单不存在", 404)
    return order


@router.post("/orders/{order_no}/transition")
def admin_transition(
    order_no: str,
    body: TransitionBody,
    db: Session = Depends(get_db_session),
    _merchant: User = Depends(current_merchant),
):
    return order_service.transition_order(db, order_no, body.toStatus, reason=body.reason)


@router.post("/orders/{order_no}/reject")
def admin_reject(
    order_no: str,
    body: RejectBody,
    db: Session = Depends(get_db_session),
    _merchant: User = Depends(current_merchant),
):
    return order_service.reject_order(db, order_no, body.reason)


@router.get("/after-sales")
def admin_after_sales(db: Session = Depends(get_db_session), _merchant: User = Depends(current_merchant)):
    return {"items": order_service.list_after_sales(db)}


@router.post("/after-sales/{sale_id}/review")
def admin_review_after_sale(
    sale_id: str,
    body: AfterSaleReviewBody,
    db: Session = Depends(get_db_session),
    _merchant: User = Depends(current_merchant),
):
    return order_service.review_after_sale(db, sale_id, body.decision, body.note)


@router.get("/menu")
def admin_menu(
    storeId: str | None = None,
    db: Session = Depends(get_db_session),
    _merchant: User = Depends(current_merchant),
):
    stores = catalog_service.list_stores(db)
    store_id = storeId or (stores[0]["id"] if stores else "")
    stock = stock_service.stock_map(db, store_id)
    sale = stock_service.on_sale_map(db, store_id)
    dishes = [enrich_dish(d, stock.get(d["id"]), False, sale.get(d["id"])) for d in catalog_service.list_dishes(db)]
    return {"storeId": store_id, "stores": stores, "dishes": dishes}


@router.put("/menu")
def admin_update_menu(
    body: StockBody,
    db: Session = Depends(get_db_session),
    _merchant: User = Depends(current_merchant),
):
    return stock_service.set_stock(db, body.storeId, body.dishId, body.remaining, body.onSale)


@router.post("/pickup/verify")
def admin_verify_pickup(
    body: PickupBody,
    db: Session = Depends(get_db_session),
    _merchant: User = Depends(current_merchant),
):
    from ..errors import AppError

    order = order_service.find_pickup_order(db, body.pickupCode, body.storeId)
    if not order:
        raise AppError("取餐码无效", 404)
    if order.get("status") != "WAITING_PICKUP":
        raise AppError("当前订单不是待取餐状态")
    return order_service.transition_order(db, order["orderNo"], "COMPLETED")
