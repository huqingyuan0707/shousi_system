"""收货地址接口。"""
from __future__ import annotations

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..auth import current_user, get_db_session
from ..models import User
from ..services import address_service

router = APIRouter(prefix="/api/addresses", tags=["addresses"])


class AddressBody(BaseModel):
    name: str | None = None
    phone: str | None = None
    detail: str | None = None
    isDefault: bool = False


@router.get("")
def list_addresses(db: Session = Depends(get_db_session), user: User = Depends(current_user)):
    return {"addresses": address_service.list_addresses(db, user.id)}


@router.post("")
def create_address(body: AddressBody, db: Session = Depends(get_db_session), user: User = Depends(current_user)):
    return address_service.save_address(
        db, user.id, {"name": body.name, "phone": body.phone, "detail": body.detail, "isDefault": body.isDefault}
    )


@router.put("/{addr_id}")
def update_address(addr_id: str, body: AddressBody, db: Session = Depends(get_db_session), user: User = Depends(current_user)):
    return address_service.save_address(
        db,
        user.id,
        {"id": addr_id, "name": body.name, "phone": body.phone, "detail": body.detail, "isDefault": body.isDefault},
    )


@router.delete("/{addr_id}")
def delete_address(addr_id: str, db: Session = Depends(get_db_session), user: User = Depends(current_user)):
    remaining = address_service.remove_address(db, user.id, addr_id)
    return {"addresses": remaining}
