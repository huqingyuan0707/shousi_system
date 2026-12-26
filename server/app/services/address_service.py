"""收货地址服务：按用户隔离的增删改查、默认地址维护与地址校验。"""
from __future__ import annotations

import random
import re
import time

from sqlalchemy.orm import Session

from ..errors import AppError
from ..models import Address

PHONE_RE = re.compile(r"^1[3-9]\d{9}$")


def normalize_address(addr) -> dict:
    a = addr if isinstance(addr, dict) else {}
    name = str(a.get("name") or "").strip()
    phone = str(a.get("phone") or "").strip()
    detail = str(a.get("detail") or "").strip()
    if not name:
        raise AppError("请填写收货人姓名")
    if not PHONE_RE.match(phone):
        raise AppError("请填写正确的 11 位手机号")
    if len(detail) < 5:
        raise AppError("请填写完整的收货地址（不少于 5 个字）")
    return {"name": name, "phone": phone, "detail": detail}


def _to_dict(row: Address) -> dict:
    return {
        "id": row.id,
        "name": row.name,
        "phone": row.phone,
        "detail": row.detail,
        "isDefault": bool(row.is_default),
    }


def list_addresses(db: Session, user_id: str) -> list:
    rows = db.query(Address).filter(Address.user_id == user_id).all()
    return [_to_dict(r) for r in rows]


def save_address(db: Session, user_id: str, input_data: dict) -> dict:
    data = normalize_address(input_data)
    items = db.query(Address).filter(Address.user_id == user_id).all()
    addr_id = input_data.get("id") or None
    is_default = bool(input_data.get("isDefault")) or len(items) == 0

    if addr_id:
        row = next((a for a in items if a.id == addr_id), None)
        if not row:
            raise AppError("地址不存在", 404)
        row.name = data["name"]
        row.phone = data["phone"]
        row.detail = data["detail"]
        row.is_default = is_default
    else:
        addr_id = "addr" + str(int(time.time() * 1000)) + str(random.randint(0, 999))
        row = Address(id=addr_id, user_id=user_id, is_default=is_default, **data)
        db.add(row)
        items.append(row)

    if is_default:
        for a in items:
            a.is_default = a.id == addr_id
    db.flush()
    return _to_dict(row)


def remove_address(db: Session, user_id: str, addr_id: str) -> list:
    items = db.query(Address).filter(Address.user_id == user_id).all()
    target = next((a for a in items if a.id == addr_id), None)
    if not target:
        return [_to_dict(a) for a in items]
    db.delete(target)
    db.flush()
    remaining = db.query(Address).filter(Address.user_id == user_id).all()
    if target.is_default and remaining:
        remaining[0].is_default = True
    db.flush()
    return [_to_dict(a) for a in remaining]
