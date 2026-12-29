"""收藏商品接口。"""
from __future__ import annotations

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ..auth import current_user, get_db_session
from ..errors import AppError
from ..models import Favorite, User
from ..services import catalog_service
from ..services.stock_service import stock_map
from .meta import enrich_dish

router = APIRouter(prefix="/api/favorites", tags=["favorites"])


class FavoriteBody(BaseModel):
    dishId: str | None = None


def _payload(db: Session, user_id: str) -> dict:
    dishes = catalog_service.dish_map(db)
    ids = [f.dish_id for f in db.query(Favorite).filter(Favorite.user_id == user_id) if f.dish_id in dishes]
    stores = catalog_service.list_stores(db)
    store_id = stores[0]["id"] if stores else ""
    stock = stock_map(db, store_id)
    items = [enrich_dish(dishes[i], stock.get(i), True) for i in ids]
    return {"favorites": ids, "dishes": items}


@router.get("")
def list_favorites(db: Session = Depends(get_db_session), user: User = Depends(current_user)):
    return _payload(db, user.id)


@router.post("")
def add_favorite(body: FavoriteBody, db: Session = Depends(get_db_session), user: User = Depends(current_user)):
    dish = catalog_service.get_dish(db, body.dishId)
    if not dish:
        raise AppError("菜品不存在")
    exists = (
        db.query(Favorite).filter(Favorite.user_id == user.id, Favorite.dish_id == dish["id"]).one_or_none()
    )
    if not exists:
        db.add(Favorite(user_id=user.id, dish_id=dish["id"]))
        db.flush()
    return _payload(db, user.id)


@router.delete("/{dish_id}")
def remove_favorite(dish_id: str, db: Session = Depends(get_db_session), user: User = Depends(current_user)):
    db.query(Favorite).filter(Favorite.user_id == user.id, Favorite.dish_id == dish_id).delete()
    db.flush()
    return _payload(db, user.id)
