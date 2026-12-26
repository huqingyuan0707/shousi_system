"""可冻结的当前时间，便于测试营业时间、优惠券有效期与超时关单。"""
from __future__ import annotations

import os
import time
from datetime import datetime

_frozen_ms: int | None = None


def freeze(ms: int | None) -> None:
    global _frozen_ms
    _frozen_ms = ms


def now_ms(now=None) -> int:
    if now is not None:
        if isinstance(now, datetime):
            return int(now.timestamp() * 1000)
        return int(now)
    if _frozen_ms is not None:
        return _frozen_ms
    env = os.environ.get("SHOUSI_NOW_MS")
    if env:
        try:
            return int(env)
        except ValueError:
            pass
    return int(time.time() * 1000)


def now_dt(now=None) -> datetime:
    return datetime.fromtimestamp(now_ms(now) / 1000)


def today_str(now=None) -> str:
    return now_dt(now).strftime("%Y-%m-%d")
