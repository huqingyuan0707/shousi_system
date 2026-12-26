"""支付适配器：对上层只暴露 pay(order, channel) -> {success, channel, transactionId, message?}

当前仅实现 mock 模式（演示用）；接入真实微信支付 / 支付宝时，需在此完成统一下单与回调验签。
simulateFail=True 用于演示「支付失败」异常流程（不扣款，返回失败原因）。
"""
from __future__ import annotations

import asyncio
import random
import time

from ..config import PAY_CHANNELS, PAY_CONFIG
from ..errors import AppError

_CHANNEL_IDS = {c["id"] for c in PAY_CHANNELS}


async def pay(order: dict, channel: str | None = None, simulate_fail: bool = False) -> dict:
    channel_id = channel or "wechat"
    if channel_id not in _CHANNEL_IDS:
        raise AppError("请选择支付方式")
    mode = PAY_CONFIG.get("mode")
    if mode == "mock":
        delay_ms = PAY_CONFIG.get("mockDelayMs") or 0
        if delay_ms > 0:
            await asyncio.sleep(delay_ms / 1000)
        if simulate_fail:
            return {"success": False, "channel": channel_id, "message": "支付失败：支付渠道繁忙，扣款未成功，请重试"}
        return {
            "success": True,
            "channel": channel_id,
            "transactionId": "MOCK" + str(int(time.time() * 1000)) + str(random.randint(0, 999)),
        }
    raise AppError("真实支付未接入：需后端统一下单并配置商户号（当前仅支持 mock 模式）")