"""收货地址服务：增删改查、默认地址维护与地址校验。

与 miniprogram/services/address-service.js 保持一致。
"""
from __future__ import annotations

import copy
import random
import re
import time

from ..errors import AppError

PHONE_RE = re.compile(r"^1[3-9]\d{9}$")


def normalize_address(addr) -> dict:
    """地址字段校验与规整（下单与地址管理共用同一套规则）。"""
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


def list_addresses(db) -> list:
    with db.transaction() as data:
        return copy.deepcopy(data["addresses"])


def get_address(db, addr_id):
    return next((a for a in list_addresses(db) if a.get("id") == addr_id), None)


def get_default_address(db):
    items = list_addresses(db)
    return next((a for a in items if a.get("isDefault")), items[0] if items else None)


def save_address(db, input_data: dict) -> dict:
    """新增或更新地址。

    - isDefault 为 true 时其余地址取消默认；首条地址自动设为默认
    - input_data 带 id 视为更新，否则新增
    """
    data = normalize_address(input_data)
    with db.transaction() as store:
        items = store["addresses"]
        addr_id = input_data.get("id") or None
        is_default = bool(input_data.get("isDefault")) or len(items) == 0
        next_id = addr_id

        if addr_id:
            exists = any(a.get("id") == addr_id for a in items)
            if not exists:
                raise AppError("地址不存在", 404)
            nxt = [
                dict(a, **data, isDefault=is_default) if a.get("id") == addr_id else a for a in items
            ]
        else:
            next_id = "addr" + str(int(time.time() * 1000)) + str(random.randint(0, 999))
            nxt = items + [dict({"id": next_id}, **data, isDefault=is_default)]

        if is_default:
            nxt = [a if a.get("id") == next_id else dict(a, isDefault=False) for a in nxt]

        store["addresses"] = nxt
        return copy.deepcopy(next((a for a in nxt if a.get("id") == next_id), None))


def remove_address(db, addr_id: str) -> list:
    """删除地址；删除的是默认地址时，把剩余第一条补为默认。地址不存在时幂等返回原列表。"""
    with db.transaction() as store:
        items = store["addresses"]
        target = next((a for a in items if a.get("id") == addr_id), None)
        if not target:
            return copy.deepcopy(items)
        nxt = [a for a in items if a.get("id") != addr_id]
        if target.get("isDefault") and nxt:
            nxt = [dict(a, isDefault=True) if idx == 0 else a for idx, a in enumerate(nxt)]
        store["addresses"] = nxt
        return copy.deepcopy(nxt)