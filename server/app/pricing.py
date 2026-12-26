"""计价规则（纯函数，金额单位为分）。

规格组默认选项：优先 defaultOptionId，其次第一个选项；支持优惠券抵扣（含适用分类范围）。
"""
from __future__ import annotations

from .config import RULES
from .errors import AppError


def default_option_id(group: dict):
    """规格组的默认选项 id：优先 defaultOptionId（须在 options 中），否则第一个选项。"""
    opts = group.get("options") or []
    if not opts:
        return None
    wanted = group.get("defaultOptionId")
    if wanted and any(o.get("id") == wanted for o in opts):
        return wanted
    return opts[0]["id"]


def needs_spec_selection(dish: dict) -> bool:
    """任一规格组存在多个选项即需要弹出规格选择。"""
    return any(len(g.get("options") or []) > 1 for g in (dish.get("specGroups") or []))


def has_extra_price(dish: dict) -> bool:
    """是否存在加价规格（用于「¥xx 起」展示）。"""
    for g in dish.get("specGroups") or []:
        for o in g.get("options") or []:
            if (o.get("priceDelta") or 0) > 0:
                return True
    return False


def calc_unit_price(dish: dict | None, selections: list | None = None) -> int:
    """规格单价 = 基础价 + 各规格组所选选项加价；未传选项时取各组默认选项。"""
    if not dish:
        raise AppError("菜品不存在")
    price = dish.get("price") or 0
    sel_map: dict = {}
    for s in selections or []:
        if isinstance(s, dict):
            sel_map[s.get("groupId")] = s.get("optionId")
    for group in dish.get("specGroups") or []:
        opts = group.get("options") or []
        if not opts:
            continue
        chosen_id = sel_map.get(group["id"]) or (
            None if group.get("required") is False else default_option_id(group)
        )
        if not chosen_id:
            continue
        opt = next((o for o in opts if o.get("id") == chosen_id), None)
        if not opt:
            raise AppError("菜品「" + dish["name"] + "」规格选项不存在")
        price += opt.get("priceDelta") or 0
    return price


def calc_coupon_applicable_amount(cart: list | None, coupon: dict | None) -> int:
    """优惠券适用商品小计：券限定分类时只累计该分类菜品，否则为全部商品小计。"""
    items = cart if isinstance(cart, list) else []
    scope_category = (coupon or {}).get("scopeCategoryId")
    if not scope_category:
        return sum((it.get("unitPrice") or 0) * (it.get("qty") or 0) for it in items)
    from .data import get_dish_by_id  # 延迟导入，避免循环依赖

    total = 0
    for it in items:
        dish = get_dish_by_id(it.get("dishId"))
        if dish and dish.get("categoryId") == scope_category:
            total += (it.get("unitPrice") or 0) * (it.get("qty") or 0)
    return total


def calc_coupon_discount(coupon: dict | None, goods_amount: int, applicable_amount: int | None = None) -> int:
    """按适用商品小计计算优惠金额：未达门槛为 0，否则取面额与适用小计的较小值。

    applicable_amount 为空时按 goods_amount 计算（兼容旧调用）。
    """
    if not coupon:
        return 0
    base = goods_amount if applicable_amount is None else applicable_amount
    if base < (coupon.get("threshold") or 0):
        return 0
    return min(coupon.get("amount") or 0, base)


def calc_order_amounts(cart: list | None, delivery_type: str = "delivery", coupon: dict | None = None) -> dict:
    """计算订单金额：商品小计、打包费、配送费、优惠、合计、起送差额、是否可结算。"""
    items = cart if isinstance(cart, list) else []
    count = sum((it.get("qty") or 0) for it in items)
    goods_amount = sum(it["unitPrice"] * it["qty"] for it in items)
    packing_fee = count * RULES["packingFeePerItem"]
    coupon_applicable = calc_coupon_applicable_amount(items, coupon) if coupon else goods_amount
    coupon_discount = calc_coupon_discount(coupon, goods_amount, coupon_applicable)

    is_delivery = delivery_type != "pickup"
    delivery_fee = 0
    if is_delivery and count > 0:
        delivery_fee = 0 if goods_amount >= RULES["freeDeliveryThreshold"] else RULES["deliveryFee"]
    total_amount = max(0, goods_amount + packing_fee + delivery_fee - coupon_discount)
    min_order_shortfall = 0
    if is_delivery and count > 0 and goods_amount < RULES["minOrderAmount"]:
        min_order_shortfall = RULES["minOrderAmount"] - goods_amount

    return {
        "count": count,
        "goodsAmount": goods_amount,
        "packingFee": packing_fee,
        "deliveryFee": delivery_fee,
        "couponDiscount": coupon_discount,
        "couponApplicableAmount": coupon_applicable,
        "totalAmount": total_amount,
        "isDelivery": is_delivery,
        "freeDelivery": is_delivery and count > 0 and delivery_fee == 0,
        "minOrderShortfall": min_order_shortfall,
        "canCheckout": count > 0 and min_order_shortfall == 0,
    }