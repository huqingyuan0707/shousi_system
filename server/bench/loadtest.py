"""shousi 后端压测脚本（httpx 异步，仅面向 8001 隔离测试实例 / shousi_test）。

用法（在 server 目录下）：
    .venv\\Scripts\\python.exe bench\\loadtest.py --scenario s0 --out bench\\results\\<run>
    .venv\\Scripts\\python.exe bench\\loadtest.py --scenario s1 --out bench\\results\\<run> --server-pid <pid> --mysql-pid <pid>
    ...
"""
from __future__ import annotations

import argparse
import asyncio
import csv
import ctypes
import json
import os
import statistics
import sys
import threading
import time
from collections import Counter, defaultdict
from ctypes import wintypes
from datetime import datetime
from pathlib import Path

import httpx
import pymysql

BASE = "http://127.0.0.1:8001"
ADDRESS = {"name": "张三", "phone": "13800138000", "detail": "朝阳区望京街道 1 号院"}
ORDER_BODY = {
    "cart": [{"dishId": "foie", "qty": 1}],
    "deliveryType": "delivery",
    "address": ADDRESS,
    "storeId": "guomao",
}


# ---------------------------------------------------------------------------
# 资源采样（Windows 进程 CPU/内存 + MySQL 连接数）
# ---------------------------------------------------------------------------
class FILETIME(ctypes.Structure):
    _fields_ = [("dwLowDateTime", wintypes.DWORD), ("dwHighDateTime", wintypes.DWORD)]


class PROCESS_MEMORY_COUNTERS(ctypes.Structure):
    _fields_ = [
        ("cb", wintypes.DWORD),
        ("PageFaultCount", wintypes.DWORD),
        ("PeakWorkingSetSize", ctypes.c_size_t),
        ("WorkingSetSize", ctypes.c_size_t),
        ("QuotaPeakPagedPoolUsage", ctypes.c_size_t),
        ("QuotaPagedPoolUsage", ctypes.c_size_t),
        ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t),
        ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
        ("PagefileUsage", ctypes.c_size_t),
        ("PeakPagefileUsage", ctypes.c_size_t),
    ]


_kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
_psapi = ctypes.WinDLL("psapi", use_last_error=True)
_kernel32.OpenProcess.restype = wintypes.HANDLE
_kernel32.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
_kernel32.GetProcessTimes.argtypes = [
    wintypes.HANDLE,
    ctypes.POINTER(FILETIME),
    ctypes.POINTER(FILETIME),
    ctypes.POINTER(FILETIME),
    ctypes.POINTER(FILETIME),
]
_kernel32.CloseHandle.argtypes = [wintypes.HANDLE]
_psapi.GetProcessMemoryInfo.argtypes = [wintypes.HANDLE, ctypes.POINTER(PROCESS_MEMORY_COUNTERS), wintypes.DWORD]


def _ft_seconds(ft: FILETIME) -> float:
    return ((ft.dwHighDateTime << 32) + ft.dwLowDateTime) / 1e7


class WinProc:
    def __init__(self, pid: int):
        self.pid = pid
        self.handle = _kernel32.OpenProcess(0x1000 | 0x0010, False, pid)  # QUERY_LIMITED_INFORMATION | VM_READ

    def cpu_seconds(self):
        if not self.handle:
            return None
        c, e, k, u = FILETIME(), FILETIME(), FILETIME(), FILETIME()
        ok = _kernel32.GetProcessTimes(
            self.handle, ctypes.byref(c), ctypes.byref(e), ctypes.byref(k), ctypes.byref(u)
        )
        if not ok:
            return None
        return _ft_seconds(k) + _ft_seconds(u)

    def rss_mb(self):
        if not self.handle:
            return None
        pmc = PROCESS_MEMORY_COUNTERS()
        pmc.cb = ctypes.sizeof(PROCESS_MEMORY_COUNTERS)
        if not _psapi.GetProcessMemoryInfo(self.handle, ctypes.byref(pmc), pmc.cb):
            return None
        return round(pmc.WorkingSetSize / 1024 / 1024, 1)

    def close(self):
        if self.handle:
            _kernel32.CloseHandle(self.handle)
            self.handle = None


class ResourceSampler(threading.Thread):
    def __init__(self, server_pid: int | None, mysql_pid: int | None, interval: float = 1.0):
        super().__init__(daemon=True)
        self.interval = interval
        self.stop_event = threading.Event()
        self.samples: list[dict] = []
        self.server = WinProc(server_pid) if server_pid else None
        self.mysql = WinProc(mysql_pid) if mysql_pid else None
        self._db = None
        try:
            self._db = pymysql.connect(
                host="127.0.0.1", port=3307, user="shousi", password="shousi",
                database="shousi_test", charset="utf8mb4", autocommit=True,
            )
        except Exception:
            self._db = None
        self._prev_wall = None
        self._prev_srv_cpu = None
        self._prev_mysql_cpu = None

    def _db_stats(self) -> dict:
        if not self._db:
            return {}
        try:
            with self._db.cursor() as cur:
                cur.execute(
                    "SHOW GLOBAL STATUS WHERE Variable_name IN "
                    "('Threads_connected','Threads_running','Max_used_connections')"
                )
                data = dict(cur.fetchall())
            connected = int(data.get("Threads_connected", 0)) - 1  # 扣掉采样器自身连接
            return {
                "threadsConnected": max(connected, 0),
                "threadsRunning": max(int(data.get("Threads_running", 0)) - 1, 0),
                "maxUsedConnections": int(data.get("Max_used_connections", 0)),
            }
        except Exception:
            return {}

    def _sample(self) -> None:
        wall = time.time()
        srv_cpu = self.server.cpu_seconds() if self.server else None
        mysql_cpu = self.mysql.cpu_seconds() if self.mysql else None
        srv_pct = mysql_pct = None
        if self._prev_wall is not None:
            dt = wall - self._prev_wall
            if dt > 0:
                if srv_cpu is not None and self._prev_srv_cpu is not None:
                    srv_pct = round((srv_cpu - self._prev_srv_cpu) / dt * 100, 1)
                if mysql_cpu is not None and self._prev_mysql_cpu is not None:
                    mysql_pct = round((mysql_cpu - self._prev_mysql_cpu) / dt * 100, 1)
        sample = {
            "ts": round(wall, 3),
            "serverCpuPct": srv_pct,
            "serverRssMb": self.server.rss_mb() if self.server else None,
            "mysqlCpuPct": mysql_pct,
            "mysqlRssMb": self.mysql.rss_mb() if self.mysql else None,
        }
        sample.update(self._db_stats())
        self.samples.append(sample)
        self._prev_wall = wall
        self._prev_srv_cpu = srv_cpu
        self._prev_mysql_cpu = mysql_cpu

    def run(self) -> None:
        while not self.stop_event.is_set():
            self._sample()
            self.stop_event.wait(self.interval)

    def stop(self) -> None:
        self.stop_event.set()
        self.join(timeout=3)
        if self._db:
            try:
                self._db.close()
            except Exception:
                pass
        for proc in (self.server, self.mysql):
            if proc:
                proc.close()

    def summarize(self, start_ts: float, end_ts: float) -> dict:
        selected = [s for s in self.samples if start_ts < s["ts"] <= end_ts + 0.2]
        if not selected:
            selected = self.samples[-1:] if self.samples else []

        def vals(key):
            return [s[key] for s in selected if s.get(key) is not None]

        srv_cpu = vals("serverCpuPct")
        srv_rss = vals("serverRssMb")
        my_cpu = vals("mysqlCpuPct")
        my_rss = vals("mysqlRssMb")
        conns = vals("threadsConnected")
        running = vals("threadsRunning")
        max_used = vals("maxUsedConnections")
        return {
            "samples": len(selected),
            "serverCpuPctAvg": round(statistics.mean(srv_cpu), 1) if srv_cpu else None,
            "serverCpuPctMax": round(max(srv_cpu), 1) if srv_cpu else None,
            "serverRssMbMax": max(srv_rss) if srv_rss else None,
            "mysqlCpuPctAvg": round(statistics.mean(my_cpu), 1) if my_cpu else None,
            "mysqlCpuPctMax": round(max(my_cpu), 1) if my_cpu else None,
            "mysqlRssMbMax": max(my_rss) if my_rss else None,
            "threadsConnectedAvg": round(statistics.mean(conns), 1) if conns else None,
            "threadsConnectedMax": max(conns) if conns else None,
            "threadsRunningMax": max(running) if running else None,
            "maxUsedConnections": max(max_used) if max_used else None,
        }


# ---------------------------------------------------------------------------
# 请求与统计
# ---------------------------------------------------------------------------
def percentile(sorted_vals: list[float], pct: float) -> float:
    if not sorted_vals:
        return 0.0
    k = (len(sorted_vals) - 1) * pct
    f = int(k)
    c = min(f + 1, len(sorted_vals) - 1)
    return sorted_vals[f] + (sorted_vals[c] - sorted_vals[f]) * (k - f)


async def timed(client: httpx.AsyncClient, method: str, path: str, **kwargs):
    t0 = time.perf_counter()
    try:
        resp = await client.request(method, path, **kwargs)
        return resp, resp.status_code, (time.perf_counter() - t0) * 1000
    except httpx.TimeoutException:
        return None, 0, (time.perf_counter() - t0) * 1000
    except httpx.RequestError:
        return None, -1, (time.perf_counter() - t0) * 1000


def make_client(vu: int, token: str | None = None) -> httpx.AsyncClient:
    headers = {"Connection": "keep-alive"}
    if token:
        headers["Authorization"] = "Bearer " + token
    cap = max(40, vu * 2 + 10)
    return httpx.AsyncClient(
        base_url=BASE,
        timeout=httpx.Timeout(30.0),
        limits=httpx.Limits(max_connections=cap, max_keepalive_connections=cap),
        headers=headers,
    )


async def run_load_step(name: str, vu: int, duration: float, one_iter, token: str | None, sampler: ResourceSampler | None) -> dict:
    records: list[tuple[str, int, float]] = []
    stop_at = time.perf_counter() + duration
    async with make_client(vu, token) as client:
        async def worker(vu_idx: int):
            i = 0
            local: list[tuple[str, int, float]] = []
            while time.perf_counter() < stop_at:
                try:
                    local.extend(await one_iter(client, vu_idx, i))
                except Exception:
                    local.append(("unexpected", -2, 0.0))
                i += 1
            return local

        wall_start = time.time()
        perf_start = time.perf_counter()
        batches = await asyncio.gather(*[worker(v) for v in range(vu)])
        perf_end = time.perf_counter()
        wall_end = time.time()
    for batch in batches:
        records.extend(batch)
    elapsed = max(perf_end - perf_start, 0.001)

    by_kind: dict[str, list[tuple[int, float]]] = defaultdict(list)
    for kind, status, lat in records:
        by_kind[kind].append((status, lat))

    def stats_for(rows: list[tuple[int, float]]) -> dict:
        lats = sorted(r[1] for r in rows)
        status_counts = Counter(str(r[0]) for r in rows)
        total = len(rows)
        ok = sum(1 for r in rows if 200 <= r[0] < 300)
        five_xx = sum(1 for r in rows if r[0] >= 500)
        return {
            "total": total,
            "rps": round(total / elapsed, 2),
            "successCount": ok,
            "successRate": round(ok / total, 4) if total else 0,
            "errorRate": round((total - ok) / total, 4) if total else 0,
            "fiveXx": five_xx,
            "statusCounts": dict(status_counts),
            "p50Ms": round(percentile(lats, 0.50), 1),
            "p95Ms": round(percentile(lats, 0.95), 1),
            "p99Ms": round(percentile(lats, 0.99), 1),
            "maxMs": round(max(lats), 1) if lats else 0,
        }

    kinds = {k: stats_for(v) for k, v in sorted(by_kind.items())}
    all_rows = [(r[1], r[2]) for r in records]
    overall = stats_for(all_rows)
    res = {
        "step": name,
        "concurrency": vu,
        "plannedDurationSec": duration,
        "elapsedSec": round(elapsed, 2),
        "total": overall["total"],
        "rps": overall["rps"],
        "successRate": overall["successRate"],
        "errorRate": overall["errorRate"],
        "fiveXx": overall["fiveXx"],
        "statusCounts": overall["statusCounts"],
        "p50Ms": overall["p50Ms"],
        "p95Ms": overall["p95Ms"],
        "p99Ms": overall["p99Ms"],
        "maxMs": overall["maxMs"],
        "kinds": kinds,
        "resources": sampler.summarize(wall_start, wall_end) if sampler else None,
        "wallStart": wall_start,
    }
    res["_records"] = [(name, k, s, round(l, 2)) for k, s, l in records]
    return res


def write_raw_csv(path: Path, steps: list[dict]) -> None:
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["step", "kind", "status", "latency_ms"])
        for st in steps:
            for row in st.get("_records", []):
                w.writerow(row)


def strip_records(steps: list[dict]) -> list[dict]:
    return [{k: v for k, v in st.items() if k != "_records"} for st in steps]


# ---------------------------------------------------------------------------
# 场景实现
# ---------------------------------------------------------------------------
async def run_s0(out_dir: Path) -> None:
    """1 并发功能冒烟 + 创建压测专用用户。"""
    stamp = out_dir.name.replace("-", "")
    nickname = ("压测_" + stamp)[:20]
    checks = []
    async with httpx.AsyncClient(base_url=BASE, timeout=httpx.Timeout(30.0)) as client:
        async def step(key: str, method: str, path: str, **kw):
            resp, status, lat = await timed(client, method, path, **kw)
            body = None
            try:
                body = resp.json() if resp is not None else None
            except Exception:
                body = None
            checks.append({"check": key, "method": method, "path": path, "status": status, "latencyMs": round(lat, 2)})
            return status, body

        st, login = await step("login", "POST", "/api/auth/login", json={"nickname": nickname})
        assert st == 200, f"login failed: {st} {login}"
        token = login["token"]
        user = login["user"]
        user_id = user["id"]
        headers = {"Authorization": "Bearer " + token}

        # 隔离性校验：新用户只应存在 shousi_test
        c_test = pymysql.connect(host="127.0.0.1", port=3307, user="shousi", password="shousi", database="shousi_test", charset="utf8mb4")
        c_prod = pymysql.connect(host="127.0.0.1", port=3307, user="shousi", password="shousi", database="shousi", charset="utf8mb4")
        try:
            with c_test.cursor() as cur:
                cur.execute("SELECT COUNT(*) FROM users WHERE id=%s", (user_id,))
                in_test = cur.fetchone()[0]
            with c_prod.cursor() as cur:
                cur.execute("SELECT COUNT(*) FROM users WHERE id=%s", (user_id,))
                in_prod = cur.fetchone()[0]
            assert in_test == 1 and in_prod == 0, f"isolation check failed: test={in_test} prod={in_prod}"
        finally:
            c_test.close(); c_prod.close()

        st, meta = await step("meta", "GET", "/api/meta?storeId=guomao")
        assert st == 200 and len(meta.get("stores", [])) >= 1 and len(meta.get("categories", [])) > 0, "meta failed"
        st, menu = await step("menu_with_token", "GET", "/api/menu?storeId=guomao", headers=headers)
        assert st == 200 and len(menu.get("dishes", [])) == 20, f"menu failed: {st} {len((menu or {}).get('dishes', []))}"
        st, profile = await step("profile", "GET", "/api/profile", headers=headers)
        assert st == 200 and profile.get("nickname") == nickname, "profile failed"
        st, orders = await step("orders_list", "GET", "/api/orders?status=all&page=1&pageSize=10", headers=headers)
        assert st == 200 and isinstance(orders.get("orders"), list), "orders list failed"
        st, created = await step("create_order", "POST", "/api/orders", json=ORDER_BODY, headers=headers)
        assert st == 200 and created.get("orderNo"), f"create order failed: {st} {created}"
        order_no = created["orderNo"]
        st, detail = await step("order_detail", "GET", f"/api/orders/{order_no}", headers=headers)
        assert st == 200 and detail.get("orderNo") == order_no, "order detail failed"

    state = {
        "base": BASE,
        "nickname": nickname,
        "userId": user_id,
        "token": token,
        "smokeOrderNo": order_no,
        "smokeChecks": checks,
        "createdAt": datetime.now().isoformat(timespec="seconds"),
    }
    (out_dir / "state.json").write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")
    result = {"scenario": "s0_smoke", "pass": True, "base": BASE, "nickname": nickname, "userId": user_id, "checks": checks}
    (out_dir / "s0_smoke.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print("S0 PASS", json.dumps({"user": user_id, "orderNo": order_no, "checks": len(checks)}, ensure_ascii=False))
    for c in checks:
        print(" ", c["check"], c["method"], c["path"], "->", c["status"], f"{c['latencyMs']}ms")


async def run_read_scenario(scenario: str, out_dir: Path, sampler: ResourceSampler | None) -> None:
    state = json.loads((out_dir / "state.json").read_text(encoding="utf-8"))
    token = state["token"]
    steps_cfg = [(f"{scenario}-10vu", 10, 60), (f"{scenario}-30vu", 30, 60), (f"{scenario}-60vu", 60, 60), (f"{scenario}-120vu", 120, 60)]
    steps = []
    if scenario == "s1":
        async def one_iter(client, vu, i):
            if i % 2 == 0:
                resp, st, lat = await timed(client, "GET", "/api/meta?storeId=guomao")
                return [("meta", st, lat)]
            resp, st, lat = await timed(client, "GET", "/api/menu?storeId=guomao")
            return [("menu", st, lat)]
        use_token = None
    else:
        async def one_iter(client, vu, i):
            if i % 2 == 0:
                resp, st, lat = await timed(client, "GET", "/api/profile")
                return [("profile", st, lat)]
            resp, st, lat = await timed(client, "GET", "/api/orders?status=all&page=1&pageSize=10")
            return [("orders", st, lat)]
        use_token = token

    for name, vu, dur in steps_cfg:
        res = await run_load_step(name, vu, dur, one_iter, use_token, sampler)
        print(name, "total=", res["total"], "rps=", res["rps"], "p95=", res["p95Ms"], "err=", res["errorRate"],
              "status=", res["statusCounts"], "srvCpu=", (res["resources"] or {}).get("serverCpuPctAvg"),
              flush=True)
        steps.append(res)
        await asyncio.sleep(1.5)

    write_raw_csv(out_dir / f"{scenario}_raw.csv", steps)
    # 通过标准
    reasons = []
    for st in steps:
        vu = st["concurrency"]
        limit = 200 if vu <= 30 else (500 if vu == 60 else 1000)
        if st["p95Ms"] > limit:
            reasons.append(f"{st['step']} P95 {st['p95Ms']}ms > {limit}ms")
        if st["errorRate"] >= 0.005:
            reasons.append(f"{st['step']} 错误率 {st['errorRate']} >= 0.5%")
        if st["fiveXx"] > 0:
            reasons.append(f"{st['step']} 5xx={st['fiveXx']}")
    result = {
        "scenario": "s1_read_public" if scenario == "s1" else "s2_read_auth",
        "base": BASE,
        "pass": not reasons,
        "reasons": reasons,
        "steps": strip_records(steps),
    }
    (out_dir / f"{scenario}_{'read_public' if scenario == 's1' else 'read_auth'}.json").write_text(
        json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(scenario.upper(), "PASS" if not reasons else "FAIL", reasons)


async def run_s3(out_dir: Path, sampler: ResourceSampler | None) -> None:
    state = json.loads((out_dir / "state.json").read_text(encoding="utf-8"))
    token = state["token"]
    steps_cfg = [("s3-10vu", 10, 45), ("s3-30vu", 30, 45), ("s3-60vu", 60, 45)]

    async def one_iter(client, vu, i):
        resp, st, lat = await timed(client, "POST", "/api/orders", json=ORDER_BODY)
        return [("create", st, lat)]

    steps = []
    for name, vu, dur in steps_cfg:
        res = await run_load_step(name, vu, dur, one_iter, token, sampler)
        print(name, "total=", res["total"], "rps=", res["rps"], "p95=", res["p95Ms"],
              "status=", res["statusCounts"], flush=True)
        steps.append(res)
        await asyncio.sleep(1.5)
    write_raw_csv(out_dir / "s3_raw.csv", steps)
    reasons = []
    for st in steps:
        if st["fiveXx"] > 0:
            reasons.append(f"{st['step']} 5xx={st['fiveXx']}")
        if st["kinds"].get("create", {}).get("total", 0) == 0:
            reasons.append(f"{st['step']} no requests")
    result = {"scenario": "s3_write_create_order", "base": BASE, "pass": not reasons, "reasons": reasons, "steps": strip_records(steps)}
    (out_dir / "s3_write.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print("S3", "PASS" if not reasons else "FAIL", reasons)


async def run_s4(out_dir: Path, sampler: ResourceSampler | None) -> None:
    state = json.loads((out_dir / "state.json").read_text(encoding="utf-8"))
    token = state["token"]
    steps_cfg = [("s4-5vu", 5, 60), ("s4-10vu", 10, 60)]

    async def one_iter(client, vu, i):
        resp, st, lat = await timed(client, "POST", "/api/orders", json=ORDER_BODY)
        out = [("create", st, lat)]
        if st == 200 and resp is not None:
            order_no = resp.json().get("orderNo")
            resp2, st2, lat2 = await timed(client, "POST", f"/api/orders/{order_no}/pay", json={"channel": "wechat"})
            out.append(("pay", st2, lat2))
        return out

    steps = []
    for name, vu, dur in steps_cfg:
        res = await run_load_step(name, vu, dur, one_iter, token, sampler)
        print(name, "total=", res["total"], "rps=", res["rps"], "p95=", res["p95Ms"],
              "status=", res["statusCounts"], "kinds=", {k: (v["total"], v["statusCounts"], v["p95Ms"]) for k, v in res["kinds"].items()}, flush=True)
        steps.append(res)
        await asyncio.sleep(1.5)
    write_raw_csv(out_dir / "s4_raw.csv", steps)
    reasons = []
    for st in steps:
        if st["fiveXx"] > 0:
            reasons.append(f"{st['step']} 5xx={st['fiveXx']}")
        pay = st["kinds"].get("pay")
        if not pay:
            reasons.append(f"{st['step']} 无支付请求")
        elif pay["successRate"] < 0.99:
            reasons.append(f"{st['step']} 支付成功率 {pay['successRate']} < 99%")
    result = {"scenario": "s4_write_create_pay", "base": BASE, "pass": not reasons, "reasons": reasons, "steps": strip_records(steps)}
    (out_dir / "s4_write_chain.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print("S4", "PASS" if not reasons else "FAIL", reasons)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--scenario", required=True, choices=["s0", "s1", "s2", "s3", "s4"])
    parser.add_argument("--out", required=True)
    parser.add_argument("--server-pid", type=int, default=None)
    parser.add_argument("--mysql-pid", type=int, default=None)
    args = parser.parse_args()
    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    sampler = None
    if args.scenario != "s0":
        sampler = ResourceSampler(args.server_pid, args.mysql_pid)
        sampler.start()
        time.sleep(1.2)  # 采集一个基线样本
    try:
        if args.scenario == "s0":
            asyncio.run(run_s0(out_dir))
        elif args.scenario in ("s1", "s2"):
            asyncio.run(run_read_scenario(args.scenario, out_dir, sampler))
        elif args.scenario == "s3":
            asyncio.run(run_s3(out_dir, sampler))
        elif args.scenario == "s4":
            asyncio.run(run_s4(out_dir, sampler))
    finally:
        if sampler:
            sampler.stop()


if __name__ == "__main__":
    main()