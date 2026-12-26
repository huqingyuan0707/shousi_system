"""评价图 / 头像上传。"""
from __future__ import annotations

import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, UploadFile

from ..auth import current_user
from ..errors import AppError
from ..models import User
from ..settings import upload_dir

router = APIRouter(prefix="/api/uploads", tags=["uploads"])

ALLOWED = {".jpg", ".jpeg", ".png", ".webp", ".gif"}


@router.post("")
async def upload(file: UploadFile = File(...), _user: User = Depends(current_user)):
    suffix = Path(file.filename or "").suffix.lower() or ".jpg"
    if suffix not in ALLOWED:
        raise AppError("仅支持 jpg / png / webp / gif 图片")
    data = await file.read()
    if len(data) > 5 * 1024 * 1024:
        raise AppError("图片不能超过 5MB")
    name = uuid.uuid4().hex + suffix
    path = upload_dir() / name
    path.write_bytes(data)
    return {"url": "/uploads/" + name}
