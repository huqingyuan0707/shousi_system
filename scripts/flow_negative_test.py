"""多轮正向流程与阴性用例：对照点单页补齐方案的验收项。

默认打本地 API http://127.0.0.1:8000。
用法：
  server\\.venv\\Scripts\\python.exe scripts/flow_negative_test.py
"""
from __future__ import annotations

import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
API = "http://127.0.0.1:8000"
ADDRESS = {"name": "林先生", "phone": "13800138000", "detail": "北京市朝阳区建国门外大街 1 号国贸商城"}
ROUNDS = 3


class Fail(Exception):
    pass


def request(method: str, path: str, body=None, token: str | None = None):
    data = None if body is None else json.dumps(body).encode("utf-8")
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    req = urllib.request.Request(API + path, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=15) as res:
            raw = res.read().decode("utf-8")
            return res.status, json.loads(raw) if raw else {}
    except urllib.error.HTTPError as err:
        raw = err.read().decode("utf-8")
        try:
            payload = json.loads(raw) if raw else {}
        except json.JSONDecodeError:
            payload = {"detail": raw}
        return err.code, payload


def expect(cond: bool, message: str):
    if not cond:
        raise Fail(message)


def expect_status(status: int, payload: dict, want: int, detail: str | None = None):
    expect(status == want, "HTTP " + str(status) + " != " + str(want) + " " + json.dumps(payload, ensure_ascii=False))
    if detail is not None:
        expect(payload.get("detail") == detail, "detail=" + str(payload.get("detail")) + " want=" + detail)


def login(nickname: str) -> str:
    status, payload = request("POST", "/api/auth/login", {"nickname": nickname})
    expect_status(status, payload, 200)
    token = payload.get("token")
    expect(bool(token), "登录未返回 token")
    return token


def admin_login() -> str:
    status, payload = request("POST", "/api/admin/login", {"username": "admin", "password": "shousi-admin"})
    expect_status(status, payload, 200)
    return payload["token"]


def dish_map(store_id: str = "guomao") -> dict:
    status, payload = request("GET", "/api/menu?storeId=" + store_id)
    expect_status(status, payload, 200)
    return {d["id"]: d for d in payload.get("dishes") or []}


def pick_slot(store_id: str, kind: str) -> str:
    status, payload = request("GET", "/api/meta?storeId=" + store_id)
    expect_status(status, payload, 200)
    slots = payload.get("pickupTimeSlots" if kind == "pickup" else "deliveryTimeSlots") or []
    expect(bool(slots), "缺少" + kind + "时段")
    return slots[0]


def create_order(token: str, cart, **extra):
    body = {"cart": cart, "deliveryType": "delivery", "storeId": "guomao", "address": ADDRESS}
    body.update(extra)
    return request("POST", "/api/orders", body, token)


def pay(token: str, order_no: str, channel: str = "wechat"):
    return request("POST", "/api/orders/" + order_no + "/pay", {"channel": channel}, token)


def fulfill_delivery(admin: str, order_no: str):
    for to_status in ("MAKING", "DELIVERING", "COMPLETED"):
        status, payload = request(
            "POST",
            "/api/admin/orders/" + order_no + "/transition",
            {"toStatus": to_status},
            admin,
        )
        expect_status(status, payload, 200)
        expect(payload.get("status") == to_status, order_no + " 未进入 " + to_status)


def check_source_copy():
    help_src = (ROOT / "apps/client/src/pages/help/index.tsx").read_text(encoding="utf-8")
    expect("满 30" not in help_src and "满 68" not in help_src, "帮助页仍含旧起送/免配送文案")
    expect("15" in help_src and "34" in help_src, "帮助页未写入当前 15/34 规则")
    admin_src = (ROOT / "apps/admin/src/App.tsx").read_text(encoding="utf-8")
    expect("unitPriceDefault" in admin_src, "后台菜单未改用默认规格价")
    menu_src = (ROOT / "apps/client/src/pages/menu/index.tsx").read_text(encoding="utf-8")
    expect("已售罄" in menu_src and "已下架" in menu_src and "起" in menu_src, "点餐页缺少售罄/下架/起价展示")
    checkout_src = (ROOT / "apps/client/src/pages/checkout/index.tsx").read_text(encoding="utf-8")
    expect("payChannels" in checkout_src and "优惠券抵扣" in checkout_src, "结算页缺少支付方式或优惠抵扣")
    expect("没有待结算的商品" in checkout_src, "结算页缺少空购物车提示")


def check_menu_contract():
    status, ready = request("GET", "/api/ready")
    expect_status(status, ready, 200)
    expect(ready.get("database") in ("mysql", "mariadb"), "运行库不是 MySQL/MariaDB: " + str(ready.get("database")))

    status, meta = request("GET", "/api/meta?storeId=guomao")
    expect_status(status, meta, 200)
    rules = meta.get("rules") or {}
    expect(rules.get("minOrderAmount") == 1500, "起送价不是 1500 分")
    expect(rules.get("freeDeliveryThreshold") == 3400, "免配送门槛不是 3400 分")
    expect(rules.get("deliveryFee") == 600, "配送费不是 600 分")
    channels = {c.get("id") for c in (meta.get("payChannels") or [])}
    expect("wechat" in channels and "alipay" in channels, "支付渠道不完整")
    expect(bool(meta.get("deliveryTimeSlots")), "国贸店缺少配送时段")

    status, wangjing = request("GET", "/api/meta?storeId=wangjing")
    expect_status(status, wangjing, 200)
    store = wangjing.get("store") or {}
    expect(store.get("supportsDelivery") is False, "望京店应不支持配送")

    dishes = dish_map()
    uni = dishes.get("uni") or {}
    tamago = dishes.get("tamago") or {}
    otoro = dishes.get("otoro") or {}
    expect(uni.get("soldOut") is True or (uni.get("stockRemaining") or 0) <= 0, "海胆军舰卷应为售罄")
    expect(tamago.get("onSale") is False, "玉子烧应为下架")
    expect(otoro.get("unitPriceDefault") == 3800, "蓝鳍大腹默认规格价应为 3800")
    expect(otoro.get("hasExtraPrice") is True, "蓝鳍大腹应标记加价规格")
    expect(bool(otoro.get("sales")) and bool(otoro.get("rating")) and bool(otoro.get("tags")), "菜单缺少月售/评分/标签")

    status, admin_menu = request("GET", "/api/admin/menu?storeId=guomao", token=admin_login())
    expect_status(status, admin_menu, 200)
    admin_otoro = next((d for d in admin_menu.get("dishes") or [] if d.get("id") == "otoro"), {})
    expect(admin_otoro.get("unitPriceDefault") == 3800, "后台菜单默认规格价应为 3800")
    expect(admin_otoro.get("hasExtraPrice") is True, "后台菜单应返回 hasExtraPrice")


def run_positive_rounds(admin: str):
    dishes = dish_map()
    foie = dishes.get("foie") or {}
    expect((foie.get("stockRemaining") or 0) >= ROUNDS, "鹅肝库存不足以完成多轮外卖")
    miso = dishes.get("miso") or {}
    expect((miso.get("stockRemaining") or 0) >= 1, "味噌汤库存不足，无法测自取")

    for i in range(1, ROUNDS + 1):
        token = login("多轮食客" + str(int(time.time()))[-6:] + str(i))
        slot = pick_slot("guomao", "delivery")
        status, order = create_order(
            token,
            [{"dishId": "foie", "qty": 1}],
            deliveryTime=slot,
        )
        expect_status(status, order, 200)
        expect(order.get("goodsAmount") == 2300, "第" + str(i) + "轮商品小计错误")
        expect(order.get("deliveryFee") == 600, "第" + str(i) + "轮配送费错误")
        expect(order.get("totalAmount") == 2900, "第" + str(i) + "轮应付错误")
        expect((order.get("items") or [{}])[0].get("image"), "订单缺少菜品图")
        expect((order.get("items") or [{}])[0].get("specText"), "订单缺少规格")

        status, paid = pay(token, order["orderNo"], "alipay" if i % 2 == 0 else "wechat")
        expect_status(status, paid, 200)
        expect(paid.get("status") == "PENDING_ACCEPT", "支付后状态应为待接单")
        expect(paid.get("payChannel") in ("wechat", "alipay"), "支付渠道未落库")

        fulfill_delivery(admin, order["orderNo"])
        status, done = request("GET", "/api/orders/" + order["orderNo"], token=token)
        expect_status(status, done, 200)
        expect(done.get("status") == "COMPLETED", "第" + str(i) + "轮未完成")
        expect(done.get("goodsAmount") == 2300 and done.get("deliveryFee") == 600, "详情费用字段缺失")

        status, reviewed = request(
            "POST",
            "/api/orders/" + order["orderNo"] + "/review",
            {"rating": 5, "content": "多轮评价" + str(i)},
            token,
        )
        expect_status(status, reviewed, 200)

    token = login("自取食客" + str(int(time.time()))[-6:])
    pickup_slot = pick_slot("guomao", "pickup")
    status, pickup = request(
        "POST",
        "/api/orders",
        {
            "cart": [{"dishId": "miso", "qty": 1}],
            "deliveryType": "pickup",
            "storeId": "guomao",
            "contact": {"name": "林先生", "phone": "13800138000"},
            "pickupTime": pickup_slot,
        },
        token,
    )
    expect_status(status, pickup, 200)
    expect(pickup.get("deliveryFee") == 0, "自取不应收配送费")
    status, paid = pay(token, pickup["orderNo"])
    expect_status(status, paid, 200)
    for to_status in ("MAKING", "WAITING_PICKUP"):
        status, payload = request(
            "POST",
            "/api/admin/orders/" + pickup["orderNo"] + "/transition",
            {"toStatus": to_status},
            admin,
        )
        expect_status(status, payload, 200)
    status, waiting = request("GET", "/api/orders/" + pickup["orderNo"], token=token)
    expect_status(status, waiting, 200)
    expect(bool(waiting.get("pickupCode")), "自取待取餐应有取餐码")
    status, verified = request(
        "POST",
        "/api/admin/pickup/verify",
        {"pickupCode": waiting["pickupCode"], "storeId": "guomao"},
        admin,
    )
    expect_status(status, verified, 200)
    expect(verified.get("status") == "COMPLETED", "核销后应为已完成")

    dishes = dish_map()
    otoro = dishes.get("otoro") or {}
    if (otoro.get("stockRemaining") or 0) >= 2:
        token = login("用券食客" + str(int(time.time()))[-6:])
        status, order = create_order(
            token,
            [{"dishId": "otoro", "qty": 2}],
            couponId="c128",
            deliveryTime=pick_slot("guomao", "delivery"),
        )
        expect_status(status, order, 200)
        expect(order.get("goodsAmount") == 7600, "大腹两份小计应为 7600")
        expect(order.get("couponDiscount") == 600, "满 64 减 6 未抵扣 600 分")
        expect(order.get("deliveryFee") == 0, "满 34 应免配送费")
        expect(order.get("totalAmount") == 7000, "用券后应付应为 7000")
        status, paid = pay(token, order["orderNo"])
        expect_status(status, paid, 200)
        status, reuse = create_order(
            token,
            [{"dishId": "otoro", "qty": 2}],
            couponId="c128",
            deliveryTime=pick_slot("guomao", "delivery"),
        )
        expect_status(status, reuse, 400, "优惠券已使用")
        request("POST", "/api/orders/" + order["orderNo"] + "/cancel", {"reason": "测试释放库存"}, token)


def run_negative_cases():
    token = login("阴性食客" + str(int(time.time()))[-6:])
    slot = pick_slot("guomao", "delivery")

    status, payload = create_order(token, [])
    expect_status(status, payload, 400, "购物车为空，请先选择菜品")

    status, payload = create_order(token, [{"dishId": "miso", "qty": 1}], deliveryTime=slot)
    expect_status(status, payload, 400, "外卖配送满 15 元起送，还差 9 元")

    status, payload = create_order(token, [{"dishId": "uni", "qty": 1}], deliveryTime=slot)
    expect(status == 400 and "已售罄" in str(payload.get("detail")), "售罄菜应被拒绝: " + str(payload))

    status, payload = create_order(token, [{"dishId": "tamago", "qty": 1}], deliveryTime=slot)
    expect(status == 400 and "已下架" in str(payload.get("detail")), "下架菜应被拒绝: " + str(payload))

    status, payload = create_order(
        token,
        [{"dishId": "foie", "qty": 1}],
        address=None,
        deliveryTime=slot,
    )
    expect_status(status, payload, 400, "请填写收货人姓名")

    status, payload = create_order(
        token,
        [{"dishId": "foie", "qty": 1}],
        address={"name": "张三", "phone": "138", "detail": "详细地址五个字"},
        deliveryTime=slot,
    )
    expect_status(status, payload, 400, "请填写正确的 11 位手机号")

    status, payload = create_order(
        token,
        [{"dishId": "foie", "qty": 1}],
        storeId="wangjing",
        deliveryTime=slot,
    )
    expect_status(status, payload, 400, "当前门店不支持配送，请切换门店或选择到店自取")

    status, payload = request(
        "POST",
        "/api/orders",
        {
            "cart": [{"dishId": "miso", "qty": 1}],
            "deliveryType": "pickup",
            "storeId": "guomao",
            "contact": {"name": "林先生", "phone": "13800138000"},
        },
        token,
    )
    expect_status(status, payload, 400, "请选择取餐时间")

    status, payload = create_order(
        token,
        [{"dishId": "foie", "qty": 1}],
        couponId="c128",
        deliveryTime=slot,
    )
    expect(status == 400 and "门槛" in str(payload.get("detail")), "未满门槛用券应失败: " + str(payload))

    status, payload = create_order(
        token,
        [{"dishId": "foie", "qty": 1}, {"dishId": "miso", "qty": 1}],
        couponId="c68",
        deliveryTime=slot,
    )
    expect(status == 400 and "手握" in str(payload.get("detail")), "分类券误用应失败: " + str(payload))

    status, payload = create_order(
        token,
        [{"dishId": "foie", "qty": 1}, {"dishId": "otoro", "qty": 1}],
        couponId="c100",
        deliveryTime=slot,
    )
    expect_status(status, payload, 400, "优惠券已过期")

    status, payload = create_order(
        token,
        [{"dishId": "foie", "qty": 1}],
        couponId="not-exist",
        deliveryTime=slot,
    )
    expect_status(status, payload, 400, "优惠券不存在")

    status, payload = request("POST", "/api/orders", {"cart": [{"dishId": "foie", "qty": 1}], "deliveryType": "delivery", "address": ADDRESS})
    expect(status in (401, 403), "未登录下单应被拒绝")

    status, payload = request("GET", "/api/admin/stats", token=token)
    expect(status in (401, 403), "普通用户不应访问商家统计")

    status, order = create_order(token, [{"dishId": "foie", "qty": 1}], deliveryTime=slot)
    expect_status(status, order, 200)
    status, payload = request(
        "POST",
        "/api/admin/orders/" + order["orderNo"] + "/transition",
        {"toStatus": "MAKING"},
        token,
    )
    expect(status in (401, 403), "普通用户不应履约订单")
    status, payload = pay(token, order["orderNo"], "cash")
    expect(status == 400, "非法支付渠道应失败")
    request("POST", "/api/orders/" + order["orderNo"] + "/cancel", {"reason": "阴性用例收尾"}, token)


def main() -> int:
    cases = [
        ("源码文案与展示字段", check_source_copy),
        ("菜单契约与规则", check_menu_contract),
        ("多轮下单支付履约", lambda: run_positive_rounds(admin_login())),
        ("阴性拦截", run_negative_cases),
    ]
    failed = 0
    for name, fn in cases:
        started = time.time()
        try:
            fn()
            print("PASS  " + name + "  " + str(int((time.time() - started) * 1000)) + "ms")
        except Exception as err:
            failed += 1
            print("FAIL  " + name + "  " + str(err))
    if failed:
        print("FAILED " + str(failed) + "/" + str(len(cases)))
        return 1
    print("ALL PASSED " + str(len(cases)) + "/" + str(len(cases)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
