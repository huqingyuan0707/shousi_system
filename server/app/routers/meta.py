"""门店规则、菜单、门店列表与时间选项接口。"""
from __future__ import annotations

from fastapi import APIRouter, Request

from ..config import PAY_CHANNELS, PAY_CONFIG, RULES, STORES, TIME_SLOTS
from ..data import CATEGORIES, DISHES
from ..pricing import calc_unit_price, has_extra_price, needs_spec_selection
from ..services.order_service import stock_map

router = APIRouter(prefix="/api", tags=["meta"])


def enrich_dish(dish: dict, stock_remaining: int | None = None, favorite: bool = False) -> dict:
    data = dict(dish)
    remain = dish.get("stock", 0) if stock_remaining is None else stock_remaining
    data["stockRemaining"] = remain
    data["soldOut"] = remain <= 0
    data["onSale"] = dish.get("onSale", True)
    data["favorite"] = favorite
    data["unitPriceDefault"] = calc_unit_price(dish, [])
    data["hasExtraPrice"] = has_extra_price(dish)
    data["needsSpecSelection"] = needs_spec_selection(dish)
    return data


@router.get("/health")
def health():
    return {"status": "ok"}


@router.get("/meta")
def get_meta():
    return {
        "store": STORES[0],
        "stores": STORES,
        "rules": RULES,
        "payConfig": PAY_CONFIG,
        "payChannels": PAY_CHANNELS,
        "pickupTimeSlots": TIME_SLOTS["pickup"],
        "deliveryTimeSlots": TIME_SLOTS["delivery"],
        "categories": CATEGORIES,
    }


@router.get("/menu")
def get_menu(request: Request):
    with request.app.state.db.transaction() as data:
        stock = stock_map(data)
        favorites = set(data.get("favorites") or [])
        dishes = [enrich_dish(d, stock.get(d["id"]), d["id"] in favorites) for d in DISHES]
    return {
        "categories": CATEGORIES,
        "dishes": dishes,
        "favorites": sorted(favorites),
    }