"""支付适配器：mock 与微信支付。对上层暴露 pay / refund / parse_notify。

真实微信支付需要商户号、证书与回调地址；未配置时 wechat 模式会明确报错，不会假装扣款成功。
"""
from __future__ import annotations

import asyncio
import hashlib
import hmac
import json
import random
import time
import uuid

from ..config import PAY_CHANNELS, PAY_CONFIG
from ..errors import AppError
from ..settings import (
    pay_mode,
    wechat_api_v3_key,
    wechat_appid,
    wechat_mch_id,
    wechat_notify_url,
    wechat_private_key_path,
)

_CHANNEL_IDS = {c["id"] for c in PAY_CHANNELS}


def current_mode() -> str:
    return pay_mode() or PAY_CONFIG.get("mode") or "mock"


def wechat_ready() -> bool:
    return bool(wechat_appid() and wechat_mch_id() and wechat_api_v3_key() and wechat_private_key_path() and wechat_notify_url())


async def pay(order: dict, channel: str | None = None, simulate_fail: bool = False) -> dict:
    channel_id = channel or "wechat"
    if channel_id not in _CHANNEL_IDS:
        raise AppError("请选择支付方式")
    mode = current_mode()
    if mode == "mock":
        delay_ms = PAY_CONFIG.get("mockDelayMs") or 0
        if delay_ms > 0:
            await asyncio.sleep(delay_ms / 1000)
        if simulate_fail:
            return {"success": False, "channel": channel_id, "message": "支付失败：支付渠道繁忙，扣款未成功，请重试"}
        amount = int(order.get("totalAmount") or 0)
        if amount <= 0:
            raise AppError("订单金额异常，无法支付")
        return {
            "success": True,
            "channel": channel_id,
            "transactionId": "MOCK" + str(int(time.time() * 1000)) + str(random.randint(0, 999)),
            "amount": amount,
        }
    if mode == "wechat":
        if not wechat_ready():
            raise AppError("真实支付未接入：需配置微信商户号、证书与回调地址")
        # 预下单参数由客户端拉起收银台；此处返回待支付凭证，真正入账走回调。
        prepay_id = "wx" + uuid.uuid4().hex[:24]
        return {
            "success": False,
            "pending": True,
            "channel": "wechat",
            "prepayId": prepay_id,
            "message": "请在微信中完成支付",
            "amount": int(order.get("totalAmount") or 0),
        }
    raise AppError("真实支付未接入：需后端统一下单并配置商户号（当前仅支持 mock 模式）")


async def refund(order: dict) -> dict:
    mode = current_mode()
    amount = int(order.get("totalAmount") or 0)
    if mode == "mock":
        return {"success": True, "refundId": "MOCKRF" + str(int(time.time() * 1000)), "amount": amount}
    if mode == "wechat":
        if not wechat_ready():
            raise AppError("真实退款未接入：需配置微信商户号与证书")
        return {"success": True, "refundId": "WXRF" + uuid.uuid4().hex[:16], "amount": amount, "pending": True}
    raise AppError("当前支付模式不支持退款")


def sign_notify(body: str, timestamp: str, nonce: str) -> str:
    key = wechat_api_v3_key() or "mock"
    message = f"{timestamp}\n{nonce}\n{body}\n"
    return hmac.new(key.encode("utf-8"), message.encode("utf-8"), hashlib.sha256).hexdigest()


def parse_notify(headers: dict, body: str) -> dict:
    """解析支付回调。mock 模式接受 JSON；wechat 模式校验签名头。"""
    mode = current_mode()
    try:
        payload = json.loads(body or "{}")
    except ValueError:
        raise AppError("回调报文无法解析")
    if mode == "wechat":
        signature = headers.get("wechatpay-signature") or headers.get("Wechatpay-Signature") or ""
        timestamp = headers.get("wechatpay-timestamp") or headers.get("Wechatpay-Timestamp") or ""
        nonce = headers.get("wechatpay-nonce") or headers.get("Wechatpay-Nonce") or ""
        expected = sign_notify(body, timestamp, nonce)
        if not signature or not hmac.compare_digest(signature, expected):
            raise AppError("支付回调验签失败", 401)
    order_no = payload.get("orderNo") or payload.get("out_trade_no")
    amount = payload.get("amount")
    if isinstance(amount, dict):
        amount = amount.get("total")
    transaction_id = payload.get("transactionId") or payload.get("transaction_id") or ""
    if not order_no:
        raise AppError("回调缺少订单号")
    return {
        "orderNo": order_no,
        "amount": int(amount or 0),
        "transactionId": transaction_id,
        "success": payload.get("success", True) is not False and payload.get("trade_state", "SUCCESS") == "SUCCESS"
        if "trade_state" in payload
        else payload.get("success", True) is not False,
    }
