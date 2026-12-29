"""门店规则、菜单、健康检查与时间选项接口。"""
from __future__ import annotations

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from ..auth import get_db_session, optional_user
from ..cache import ping as redis_ping
from ..config import PAY_CHANNELS, PAY_CONFIG, TIME_SLOTS
from ..hours import gen_time_slots
from ..models import Favorite, User
from ..pricing import calc_unit_price, has_extra_price, needs_spec_selection
from ..services import catalog_service
from ..services.stock_service import on_sale_map, stock_map
from ..settings import pay_mode

router = APIRouter(prefix="/api", tags=["meta"])


def enrich_dish(dish: dict, stock_remaining: int | None = None, favorite: bool = False, on_sale: bool | None = None) -> dict:
    data = dict(dish)
    remain = dish.get("stock", 0) if stock_remaining is None else stock_remaining
    data["stockRemaining"] = remain
    data["soldOut"] = remain <= 0
    data["onSale"] = dish.get("onSale", True) if on_sale is None else on_sale
    data["favorite"] = favorite
    data["unitPriceDefault"] = calc_unit_price(dish, [])
    data["hasExtraPrice"] = has_extra_price(dish)
    data["needsSpecSelection"] = needs_spec_selection(dish)
    return data


@router.get("/health")
def health():
    return {"status": "ok"}


@router.get("/ready")
def ready(request: Request, db: Session = Depends(get_db_session)):
    db.query(User).limit(1).all()
    dialect = db.get_bind().dialect.name
    return {"status": "ready", "database": dialect, "redis": redis_ping(), "payMode": pay_mode()}


@router.get("/meta")
def get_meta(storeId: str | None = None, db: Session = Depends(get_db_session)):
    stores = catalog_service.list_stores(db)
    store = catalog_service.get_store(db, storeId) or (stores[0] if stores else {})
    pay_config = dict(PAY_CONFIG)
    pay_config["mode"] = pay_mode()
    return {
        "store": store,
        "stores": stores,
        "rules": catalog_service.get_rules(db),
        "payConfig": pay_config,
        "payChannels": PAY_CHANNELS,
        "pickupTimeSlots": gen_time_slots(store, "pickup"),
        "deliveryTimeSlots": gen_time_slots(store, "delivery"),
        "legacyPickupTimeSlots": TIME_SLOTS["pickup"],
        "legacyDeliveryTimeSlots": TIME_SLOTS["delivery"],
        "categories": catalog_service.list_categories(db),
    }


@router.get("/menu")
def get_menu(
    storeId: str | None = Query(default=None),
    db: Session = Depends(get_db_session),
    user: User | None = Depends(optional_user),
):
    stores = catalog_service.list_stores(db)
    store_id = storeId or (stores[0]["id"] if stores else "")
    stock = stock_map(db, store_id)
    sale = on_sale_map(db, store_id)
    favorites = set()
    if user:
        favorites = {f.dish_id for f in db.query(Favorite).filter(Favorite.user_id == user.id)}
    dishes = [
        enrich_dish(d, stock.get(d["id"]), d["id"] in favorites, sale.get(d["id"]))
        for d in catalog_service.list_dishes(db)
    ]
    return {
        "categories": catalog_service.list_categories(db),
        "dishes": dishes,
        "favorites": sorted(favorites),
        "storeId": store_id,
    }
