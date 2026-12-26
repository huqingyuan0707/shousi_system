"""微信支付回调。"""
from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from ..auth import get_db_session
from ..services import order_service, payment

router = APIRouter(prefix="/api/pay", tags=["pay"])


@router.post("/wechat/notify")
async def wechat_notify(request: Request, db: Session = Depends(get_db_session)):
    body = (await request.body()).decode("utf-8")
    parsed = payment.parse_notify({k.lower(): v for k, v in request.headers.items()}, body)
    if not parsed.get("success"):
        return {"code": "FAIL", "message": "支付未成功"}
    order_service.apply_paid_notify(db, parsed["orderNo"], parsed["amount"], parsed.get("transactionId") or "")
    return {"code": "SUCCESS", "message": "成功"}
