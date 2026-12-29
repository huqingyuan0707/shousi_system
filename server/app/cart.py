"""购物车纯函数：条目按「菜品 + 规格组合」合并。

与用户端购物车合并规则保持一致。
"""
from __future__ import annotations

import math

from .config import RULES
from .errors import AppError
from .pricing import calc_unit_price, default_option_id


def _to_number(value) -> float:
    """对应 JS 的 Number(value) || 0。"""
    if value is None or isinstance(value, bool):
        return 0.0
    try:
        n = float(value)
    except (TypeError, ValueError):
        return 0.0
    if math.isnan(n) or math.isinf(n):
        return 0.0
    return n


def clamp_qty(qty) -> int:
    n = math.floor(_to_number(qty))
    return max(1, min(RULES["maxQtyPerItem"], n))


def normalize_selections(dish: dict, selections) -> list:
    """规整规格选择：每个规格组补齐选项（默认取第一个）；忽略不属于该菜品的脏入参。"""
    inputs = selections if isinstance(selections, list) else []
    result = []
    for group in dish.get("specGroups") or []:
        opts = group.get("options") or []
        if not opts:
            continue
        picked = next((s for s in inputs if isinstance(s, dict) and s.get("groupId") == group["id"]), None)
        option_id = picked.get("optionId") if picked else default_option_id(group)
        opt = next((o for o in opts if o.get("id") == option_id), None)
        if not opt:
            raise AppError("规格选项不存在：" + group["name"])
        result.append(
            {
                "groupId": group["id"],
                "groupName": group["name"],
                "optionId": opt["id"],
                "optionName": opt["name"],
            }
        )
    return result


def build_key(dish_id: str, selections) -> str:
    suffix = "|".join(s["groupId"] + ":" + s["optionId"] for s in (selections or []))
    return dish_id + "#" + suffix if suffix else dish_id


def build_spec_text(selections) -> str:
    if not selections:
        return "默认规格"
    return " / ".join(s["optionName"] for s in selections)


def check_dish_saleable(dish: dict, stock: int | None = None) -> None:
    """校验菜品可售：下架、售罄、库存不足分别给出对应文案。"""
    if dish.get("onSale", True) is False:
        raise AppError("商品「" + dish["name"] + "」已下架")
    remain = dish.get("stock", 0) if stock is None else stock
    if remain is not None and remain <= 0:
        raise AppError("商品「" + dish["name"] + "」已售罄")


def create_cart_item(dish: dict | None, selections, qty=None) -> dict:
    if not dish:
        raise AppError("菜品不存在")
    check_dish_saleable(dish)
    normalized = normalize_selections(dish, selections)
    unit_price = calc_unit_price(dish, normalized)
    return {
        "key": build_key(dish["id"], normalized),
        "dishId": dish["id"],
        "categoryId": dish.get("categoryId"),
        "name": dish["name"],
        "image": dish.get("image") or "",
        "selections": normalized,
        "specText": build_spec_text(normalized),
        "unitPrice": unit_price,
        "qty": clamp_qty(1 if qty is None else qty),
    }


def add_item(cart, item: dict) -> list:
    """加入购物车：同 key 合并数量，超出单品上限则封顶。"""
    items = [dict(i) for i in (cart or [])]
    idx = next((i for i, it in enumerate(items) if it["key"] == item["key"]), -1)
    if idx >= 0:
        merged = dict(items[idx])
        merged.update(
            {
                "name": item["name"],
                "image": item.get("image") or "",
                "specText": item["specText"],
                "selections": item["selections"],
                "unitPrice": item["unitPrice"],
                "qty": min(RULES["maxQtyPerItem"], items[idx]["qty"] + item["qty"]),
            }
        )
        items[idx] = merged
    else:
        new_item = dict(item)
        new_item["qty"] = clamp_qty(item["qty"])
        items.append(new_item)
    return items


def remove_item(cart, key: str) -> list:
    return [i for i in (cart or []) if i["key"] != key]


def set_qty(cart, key: str, qty) -> list:
    """设置某条目数量：<=0 视为移除。"""
    n = math.floor(_to_number(qty))
    if n <= 0:
        return remove_item(cart, key)
    return [dict(i, qty=min(RULES["maxQtyPerItem"], n)) if i["key"] == key else i for i in (cart or [])]


def update_qty(cart, key: str, delta) -> list:
    cur = next((i for i in (cart or []) if i["key"] == key), None)
    if not cur:
        return list(cart or [])
    return set_qty(cart, key, cur["qty"] + _to_number(delta))


def count_qty(cart) -> int:
    return sum((i.get("qty") or 0) for i in (cart or []))


def count_dish(cart, dish_id: str) -> int:
    return sum((i.get("qty") or 0) for i in (cart or []) if i.get("dishId") == dish_id)


def cart_from_raw(raw_items, stock_map: dict | None = None, dishes: dict | None = None) -> list:
    """把接口传入的 [{dishId, selections, qty}] 规整为购物车条目列表。

    价格、名称、规格文案全部按服务端菜单重新计算，不信任客户端传入的任何金额或文案。
    stock_map（菜品 id -> 剩余库存）用于校验合并后的累计数量不超过库存。
    dishes 为菜品 id -> 菜品字典，必须来自数据库。
    """
    catalog = dishes or {}
    merged: list = []
    for raw in raw_items or []:
        if not isinstance(raw, dict):
            raise AppError("购物车条目格式不正确")
        dish = catalog.get(raw.get("dishId"))
        if not dish:
            raise AppError("菜品不存在")
        item = create_cart_item(dish, raw.get("selections"), raw.get("qty"))
        merged = add_item(merged, item)

    if stock_map is not None:
        for it in merged:
            dish = catalog.get(it["dishId"])
            if not dish:
                continue
            remain = stock_map.get(dish["id"], dish.get("stock", 0))
            total = count_dish(merged, dish["id"])
            if total > remain:
                if remain <= 0:
                    raise AppError("商品「" + dish["name"] + "」已售罄")
                raise AppError("「" + dish["name"] + "」库存不足，仅剩 " + str(remain) + " 份")
    return merged