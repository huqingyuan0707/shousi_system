"""商家后台接口：订单看板、履约、售后审核、菜单库存。"""
from __future__ import annotations

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ..auth import current_merchant, get_db_session
from ..config import STORES
from ..data import DISHES
from ..models import User
from ..services import order_service, stock_service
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


@router.get("/orders")
def admin_orders(
    status: str = "all",
    storeId: str | None = None,
    db: Session = Depends(get_db_session),
    _merchant: User = Depends(current_merchant),
):
    return {"orders": order_service.list_all_orders(db, filter_id=status or "all", store_id=storeId)}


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
    store_id = storeId or STORES[0]["id"]
    stock = stock_service.stock_map(db, store_id)
    sale = stock_service.on_sale_map(db, store_id)
    dishes = [enrich_dish(d, stock.get(d["id"]), False, sale.get(d["id"])) for d in DISHES]
    return {"storeId": store_id, "stores": STORES, "dishes": dishes}


@router.put("/menu")
def admin_update_menu(
    body: StockBody,
    db: Session = Depends(get_db_session),
    _merchant: User = Depends(current_merchant),
):
    return stock_service.set_stock(db, body.storeId, body.dishId, body.remaining, body.onSale)
