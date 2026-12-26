"""收藏商品接口。"""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Request
from pydantic import BaseModel

from ..data import DISHES, get_dish_by_id
from ..errors import AppError
from ..services.order_service import stock_map
from .meta import enrich_dish

router = APIRouter(prefix="/api/favorites", tags=["favorites"])


class FavoriteBody(BaseModel):
    dishId: Any = None


def _favorites_payload(data: dict) -> dict:
    ids = [i for i in (data.get("favorites") or []) if get_dish_by_id(i)]
    stock = stock_map(data)
    dishes = [enrich_dish(get_dish_by_id(i), stock.get(i), True) for i in ids]
    return {"favorites": ids, "dishes": dishes}


@router.get("")
def list_favorites(request: Request):
    with request.app.state.db.transaction() as data:
        return _favorites_payload(data)


@router.post("")
def add_favorite(request: Request, body: FavoriteBody):
    dish = get_dish_by_id(body.dishId)
    if not dish:
        raise AppError("菜品不存在")
    with request.app.state.db.transaction() as data:
        ids = [i for i in (data.get("favorites") or []) if i in {d["id"] for d in DISHES}]
        if dish["id"] not in ids:
            ids.append(dish["id"])
        data["favorites"] = ids
        return _favorites_payload(data)


@router.delete("/{dish_id}")
def remove_favorite(request: Request, dish_id: str):
    with request.app.state.db.transaction() as data:
        data["favorites"] = [i for i in (data.get("favorites") or []) if i != dish_id]
        return _favorites_payload(data)