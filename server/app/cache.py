"""Redis 缓存；未配置或连不上时回退到进程内字典，保证本地与测试可运行。"""
from __future__ import annotations

import threading
import time

from .settings import redis_url

_memory: dict[str, tuple[str, float | None]] = {}
_lock = threading.RLock()
_redis = None
_redis_failed = False


def _client():
    global _redis, _redis_failed
    if _redis_failed:
        return None
    if _redis is not None:
        return _redis
    url = redis_url()
    if not url:
        return None
    try:
        import redis

        client = redis.Redis.from_url(url, decode_responses=True)
        client.ping()
        _redis = client
        return _redis
    except Exception:
        _redis_failed = True
        return None


def get(key: str) -> str | None:
    client = _client()
    if client is not None:
        return client.get(key)
    with _lock:
        item = _memory.get(key)
        if not item:
            return None
        value, exp = item
        if exp is not None and exp < time.time():
            _memory.pop(key, None)
            return None
        return value


def set(key: str, value: str, ttl: int | None = None) -> None:
    client = _client()
    if client is not None:
        if ttl:
            client.setex(key, ttl, value)
        else:
            client.set(key, value)
        return
    with _lock:
        exp = time.time() + ttl if ttl else None
        _memory[key] = (value, exp)


def delete(key: str) -> None:
    client = _client()
    if client is not None:
        client.delete(key)
        return
    with _lock:
        _memory.pop(key, None)


def incr(key: str, ttl: int) -> int:
    client = _client()
    if client is not None:
        n = int(client.incr(key))
        if n == 1:
            client.expire(key, ttl)
        return n
    with _lock:
        raw = get(key)
        n = int(raw or 0) + 1
        set(key, str(n), ttl)
        return n


def acquire_lock(key: str, ttl: int = 5) -> bool:
    client = _client()
    token = "1"
    if client is not None:
        return bool(client.set(key, token, nx=True, ex=ttl))
    with _lock:
        if get(key):
            return False
        set(key, token, ttl)
        return True


def release_lock(key: str) -> None:
    delete(key)


def ping() -> bool:
    client = _client()
    if client is None:
        return redis_url() == ""
    try:
        return bool(client.ping())
    except Exception:
        return False
