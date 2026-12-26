"""营业时间与可约时段（与小程序 rules.js / Web format.js 同一算法）。"""
from __future__ import annotations

import re
from datetime import datetime

from .clock import now_dt

_HOURS_RE = re.compile(r"(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})")


def parse_business_hours(store: dict | None) -> dict | None:
    text = str((store or {}).get("businessHours") or "")
    m = _HOURS_RE.search(text)
    if not m:
        return None
    open_min = int(m.group(1)) * 60 + int(m.group(2))
    close_min = int(m.group(3)) * 60 + int(m.group(4))
    if not (close_min > open_min):
        return None
    return {"openMin": open_min, "closeMin": close_min}


def is_open_now(store: dict | None, now=None) -> bool:
    hours = parse_business_hours(store)
    if not hours:
        return True
    d = now_dt(now) if not isinstance(now, datetime) else now
    mins = d.hour * 60 + d.minute
    return hours["openMin"] <= mins < hours["closeMin"]


def _fmt_slot(mins: int) -> str:
    h, m = divmod(mins, 60)
    return f"{h:02d}:{m:02d}"


def gen_time_slots(store: dict | None, slot_type: str, now=None) -> list[str]:
    is_pickup = slot_type == "pickup"
    asap = "尽快取餐（约 20 分钟）" if is_pickup else "尽快送达（约 40 分钟）"
    hours = parse_business_hours(store)
    if not hours:
        return [asap]
    d = now_dt(now) if not isinstance(now, datetime) else now
    lead = 30 if is_pickup else 60
    start = d.hour * 60 + d.minute + lead
    start = ((start + 29) // 30) * 30
    open_aligned = ((hours["openMin"] + 29) // 30) * 30
    if start < open_aligned:
        start = open_aligned
    last = hours["closeMin"] - 30
    slots = [asap]
    t = start
    while t <= last:
        slots.append(_fmt_slot(t) if is_pickup else f"{_fmt_slot(t)}-{_fmt_slot(t + 30)}")
        t += 30
    return slots


def normalize_asap(value: str, slot_type: str) -> str:
    text = (value or "").strip()
    if slot_type == "pickup":
        if text in ("", "尽快取餐", "尽快取餐（约 20 分钟）"):
            return "尽快取餐（约 20 分钟）" if text else ""
        return text
    if text in ("", "尽快送达", "尽快送达（约 40 分钟）"):
        return "尽快送达" if text in ("", "尽快送达") else "尽快送达（约 40 分钟）"
    return text


def is_valid_slot(store: dict | None, slot_type: str, value: str, now=None) -> bool:
    text = (value or "").strip()
    if not text:
        return False
    slots = gen_time_slots(store, slot_type, now)
    if text in slots:
        return True
    # 兼容旧客户端「尽快送达」文案
    if slot_type == "delivery" and text == "尽快送达" and slots and slots[0].startswith("尽快送达"):
        return True
    if slot_type == "pickup" and text == "尽快取餐" and slots and slots[0].startswith("尽快取餐"):
        return True
    # 宽松兜底：落在营业时间内的整点/半点仍接受，避免前后端时钟差导致误拒
    hours = parse_business_hours(store)
    if not hours:
        return True
    if slot_type == "pickup":
        m = re.fullmatch(r"(\d{1,2}):(\d{2})", text)
        if not m:
            return False
        mins = int(m.group(1)) * 60 + int(m.group(2))
        return hours["openMin"] <= mins < hours["closeMin"]
    m = re.fullmatch(r"(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})", text)
    if not m:
        return False
    start = int(m.group(1)) * 60 + int(m.group(2))
    end = int(m.group(3)) * 60 + int(m.group(4))
    return hours["openMin"] <= start < end <= hours["closeMin"]
