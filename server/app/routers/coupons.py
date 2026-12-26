"""优惠券接口。"""
from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..auth import current_user, get_db_session
from ..models import User
from ..services import coupon_service

router = APIRouter(prefix="/api/coupons", tags=["coupons"])


@router.get("")
def list_coupons(status: str = "", db: Session = Depends(get_db_session), user: User = Depends(current_user)):
    return {
        "coupons": coupon_service.list_coupons(db, user.id, status or None),
        "counts": coupon_service.summary(db, user.id),
    }
