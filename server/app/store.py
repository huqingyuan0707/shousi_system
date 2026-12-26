"""JSON 文件持久化：地址、订单、优惠券核销、库存、收藏、评价、用户资料。

- 单文件 server/data/db.json（可用环境变量 SHOUSI_DB_PATH 覆盖）
- 线程锁保护读写；写入使用「临时文件 + 原子替换」，避免进程中断留下半截文件
- 这里定位为本地演示/开发用存储
"""
from __future__ import annotations

import json
import os
import threading
from contextlib import contextmanager
from pathlib import Path

DEFAULT_PROFILE = {
    "nickname": "寿司食客",
    "avatar": "🍣",
    "memberLevel": "银卡会员",
    "points": 320,
}


def _empty_data() -> dict:
    # coupons: {couponId: {"used": True, "orderNo": "...", "usedAt": ms}}
    # stock: {dishId: 剩余份数}（缺省时按菜单默认库存初始化）
    return {
        "addresses": [],
        "orders": [],
        "coupons": {},
        "stock": {},
        "favorites": [],
        "reviews": [],
        "profile": dict(DEFAULT_PROFILE),
    }


class Database:
    def __init__(self, path):
        self.path = Path(path)
        self._lock = threading.RLock()
        self._data: dict | None = None

    def _load_locked(self) -> dict:
        if self._data is not None:
            return self._data
        data = _empty_data()
        if self.path.exists():
            try:
                raw = json.loads(self.path.read_text(encoding="utf-8"))
                if isinstance(raw, dict):
                    for key, default in data.items():
                        if key not in raw:
                            continue
                        if isinstance(default, dict) and isinstance(raw[key], dict):
                            data[key] = raw[key]
                        elif isinstance(default, list) and isinstance(raw[key], list):
                            data[key] = raw[key]
                        elif key == "profile" and isinstance(raw[key], dict):
                            data[key] = raw[key]
            except (OSError, ValueError):
                # 文件损坏时不阻断启动，按空数据继续；下次写入会覆盖为合法 JSON
                data = _empty_data()
        self._data = data
        return data

    def _save_locked(self, data: dict) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        tmp = self.path.with_name(self.path.name + ".tmp")
        tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
        os.replace(tmp, self.path)

    @contextmanager
    def transaction(self):
        """在锁内读写整份数据，退出时落盘（异常退出不落盘）。"""
        with self._lock:
            data = self._load_locked()
            yield data
            self._save_locked(data)

    def reset(self) -> None:
        """清空内存缓存并重置为空数据（主要给测试用）。"""
        with self._lock:
            self._data = _empty_data()
            self._save_locked(self._data)