"""后台任务：定时关闭超时未支付订单。"""
from __future__ import annotations

import asyncio
import logging

from .db import session_factory
from .services.order_service import close_expired_job

log = logging.getLogger("shousi.jobs")
_task: asyncio.Task | None = None


async def _loop(interval: float = 20.0):
    while True:
        await asyncio.sleep(interval)
        db = session_factory()()
        try:
            closed = close_expired_job(db)
            db.commit()
            if closed:
                log.info("closed expired orders: %s", closed)
        except Exception:
            db.rollback()
            log.exception("expire job failed")
        finally:
            db.close()


def start(interval: float = 20.0) -> None:
    global _task
    if _task and not _task.done():
        return
    _task = asyncio.create_task(_loop(interval))


def stop() -> None:
    global _task
    if _task:
        _task.cancel()
        _task = None
