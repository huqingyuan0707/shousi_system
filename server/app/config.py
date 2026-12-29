"""业务规则、门店信息与支付配置。

按《寿司点单小程序信息架构与交互流程》更新：
- 多个门店（含「不支持配送」门店用于异常态演示）
- 订单状态机：待付款 → 待接单 → 制作中 → 待取餐 / 配送中 → 已完成，另有已取消 / 超时关闭
- 金额统一使用整数「分」，禁止浮点数参与金额计算
"""
from __future__ import annotations

import os
from pathlib import Path

RULES = {
    "minOrderAmount": 1500,  # 外卖配送起送金额：15 元
    "deliveryFee": 600,  # 外卖配送费：6 元
    "freeDeliveryThreshold": 3400,  # 商品小计满 34 元免配送费
    "packingFeePerItem": 0,  # 打包费：暂不收取
    "payTimeoutMinutes": 15,  # 待支付订单超时自动关闭：15 分钟
    "maxQtyPerItem": 99,  # 单个购物车条目最大数量
}

# 门店列表：supoortsDelivery=False 的门店用于「当前门店不支持配送」状态演示
STORES = [
    {
        "id": "guomao",
        "name": "鮨 · 松本",
        "branch": "国贸店",
        "fullName": "鮨 · 松本（国贸店）",
        "slogan": "当日鲜鱼，按份现做",
        "address": "北京市朝阳区建国门外大街 1 号国贸商城 B2 层",
        "phone": "010-6505-2888",
        "businessHours": "10:30 - 21:30",
        "supportsDelivery": True,
        "pickupEstimateMinutes": 20,  # 到店自取预计取餐时间（分钟）
        "deliveryEstimateMinutes": 40,  # 外卖配送预计送达时间（分钟）
    },
    {
        "id": "wangjing",
        "name": "鮨 · 松本",
        "branch": "望京店",
        "fullName": "鮨 · 松本（望京店）",
        "slogan": "堂食专门店，仅支持到店自取",
        "address": "北京市朝阳区望京街道阜通东大街 6 号院 1 号楼底商",
        "phone": "010-6505-2999",
        "businessHours": "11:00 - 22:00",
        "supportsDelivery": False,
        "pickupEstimateMinutes": 25,
        "deliveryEstimateMinutes": 50,
    },
]

# 默认门店（兼容旧调用）
STORE = STORES[0]

PAY_CONFIG = {
    # mock：模拟支付，用于开发与演示；wechat：真实微信支付（需商户号与证书）
    "mode": "mock",
    "mockDelayMs": 300,
    # 是否展示「模拟支付失败」演示开关（与小程序端一致，默认隐藏）
    "showSimulateFail": False,
}

# 收银台可选支付方式
PAY_CHANNELS = [
    {"id": "wechat", "name": "微信支付"},
    {"id": "alipay", "name": "支付宝"},
]

# 取餐 / 配送时间选项（由前端以单选标签呈现；第一项为默认）
TIME_SLOTS = {
    "pickup": ["尽快取餐（约 20 分钟）", "12:00", "12:30", "13:00", "13:30", "18:00", "18:30", "19:00"],
    "delivery": ["尽快送达（约 40 分钟）", "12:00-12:30", "12:30-13:00", "13:00-13:30", "18:00-18:30", "19:00-19:30"],
}

SERVER_DIR = Path(__file__).resolve().parent.parent
PROJECT_DIR = SERVER_DIR.parent
ASSET_DIR = PROJECT_DIR / "apps" / "client" / "src" / "assets"

ORDER_STATUS = {
    "PENDING_PAY": "PENDING_PAY",
    "PENDING_ACCEPT": "PENDING_ACCEPT",
    "MAKING": "MAKING",
    "WAITING_PICKUP": "WAITING_PICKUP",
    "DELIVERING": "DELIVERING",
    "COMPLETED": "COMPLETED",
    "CANCELLED": "CANCELLED",
    "CLOSED": "CLOSED",
}

STATUS_TEXT = {
    "PENDING_PAY": "待付款",
    "PENDING_ACCEPT": "待接单",
    "MAKING": "制作中",
    "WAITING_PICKUP": "待取餐",
    "DELIVERING": "配送中",
    "COMPLETED": "已完成",
    "CANCELLED": "已取消",
    "CLOSED": "已取消",
    # 兼容旧数据：历史订单状态 PAID
    "PAID": "制作中",
}

DELIVERY_TYPE = {"DELIVERY": "delivery", "PICKUP": "pickup"}

REFUND_STATUS_TEXT = {
    "none": "",
    "refunding": "退款处理中",
    "refunded": "已原路退款",
}

# 订单状态机（对应文档「六、订单状态流转」）：
# 待付款 -> 待接单（支付成功） / 已取消（用户取消） / 超时关闭（支付超时）
# 待接单 -> 制作中（商家接单） / 已取消（商家拒单或用户取消）
# 制作中 -> 待取餐（自取单） / 配送中（外卖单）
# 待取餐 -> 已完成
# 配送中 -> 已完成
TRANSITIONS = {
    "PENDING_PAY": ["PENDING_ACCEPT", "CANCELLED", "CLOSED"],
    "PENDING_ACCEPT": ["MAKING", "CANCELLED"],
    "MAKING": ["WAITING_PICKUP", "DELIVERING", "CANCELLED"],
    "WAITING_PICKUP": ["COMPLETED", "CANCELLED"],
    "DELIVERING": ["COMPLETED"],
    "COMPLETED": [],
    "CANCELLED": [],
    "CLOSED": [],
}


def status_text(order: dict) -> str:
    """订单状态展示文案；兼容历史 PAID 状态。"""
    status = order.get("status")
    if status == "PAID":
        return "待取餐" if order.get("deliveryType") == DELIVERY_TYPE["PICKUP"] else "制作中"
    return STATUS_TEXT.get(status, status or "")


def db_path() -> Path:
    """数据文件路径，可用环境变量 SHOUSI_DB_PATH 覆盖（测试或多实例时使用）。"""
    env = os.environ.get("SHOUSI_DB_PATH")
    if env:
        return Path(env)
    return SERVER_DIR / "data" / "db.json"


def format_yuan_number(fen: int) -> str:
    """把「分」转成用于提示文案的元数字符串：3000 -> '30'，2250 -> '22.5'，2255 -> '22.55'。"""
    n = int(fen)
    if n % 100 == 0:
        return str(n // 100)
    text = f"{n / 100:.2f}".rstrip("0").rstrip(".")
    return text