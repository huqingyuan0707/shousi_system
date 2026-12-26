"""收货地址接口。"""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Request
from pydantic import BaseModel

from ..services import address_service

router = APIRouter(prefix="/api/addresses", tags=["addresses"])


class AddressBody(BaseModel):
    name: Any = None
    phone: Any = None
    detail: Any = None
    isDefault: Any = False


@router.get("")
def list_addresses(request: Request):
    return {"addresses": address_service.list_addresses(request.app.state.db)}


@router.post("")
def create_address(request: Request, body: AddressBody):
    addr = address_service.save_address(
        request.app.state.db,
        {"name": body.name, "phone": body.phone, "detail": body.detail, "isDefault": body.isDefault},
    )
    return addr


@router.put("/{addr_id}")
def update_address(request: Request, addr_id: str, body: AddressBody):
    addr = address_service.save_address(
        request.app.state.db,
        {
            "id": addr_id,
            "name": body.name,
            "phone": body.phone,
            "detail": body.detail,
            "isDefault": body.isDefault,
        },
    )
    return addr


@router.delete("/{addr_id}")
def delete_address(request: Request, addr_id: str):
    remaining = address_service.remove_address(request.app.state.db, addr_id)
    return {"addresses": remaining}