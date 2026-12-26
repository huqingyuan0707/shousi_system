"""订单接口测试：覆盖下单校验、金额重算、取餐联系人与预计时间、支付方式、支付幂等、取消、超时关闭、状态机、列表筛选。"""
from .conftest import ADDRESS


def _order_payload(cart, **extra):
    payload = {"cart": cart, "deliveryType": "delivery", "address": ADDRESS}
    payload.update(extra)
    return payload


def _create(client, cart, **extra):
    res = client.post("/api/orders", json=_order_payload(cart, **extra))
    assert res.status_code == 200, res.text
    return res.json()


def test_create_order_empty_cart(client):
    res = client.post("/api/orders", json=_order_payload([]))
    assert res.status_code == 400
    assert res.json()["detail"] == "购物车为空，请先选择菜品"


def test_create_order_below_min_order(client):
    res = client.post("/api/orders", json=_order_payload([{"dishId": "miso", "qty": 1}]))
    assert res.status_code == 400
    assert res.json()["detail"] == "外卖配送满 30 元起送，还差 18 元"


def test_create_order_address_validation(client):
    cart = [{"dishId": "foie", "qty": 1}]
    res = client.post("/api/orders", json={"cart": cart, "deliveryType": "delivery", "address": None})
    assert res.status_code == 400
    assert res.json()["detail"] == "请填写收货人姓名"

    res = client.post(
        "/api/orders",
        json={
            "cart": cart,
            "deliveryType": "delivery",
            "address": {"name": "张三", "phone": "138", "detail": "详细地址五个字"},
        },
    )
    assert res.status_code == 400
    assert res.json()["detail"] == "请填写正确的 11 位手机号"


def test_create_delivery_order_amounts_and_fields(client):
    order = _create(client, [{"dishId": "foie", "qty": 1}])
    assert order["orderNo"].startswith("SS") and len(order["orderNo"]) == 20
    assert order["status"] == "PENDING_PAY"
    assert order["statusText"] == "待付款"
    assert order["deliveryType"] == "delivery"
    assert order["goodsAmount"] == 4600
    assert order["deliveryFee"] == 600
    assert order["packingFee"] == 0
    assert order["couponDiscount"] == 0
    assert order["totalAmount"] == 5200
    assert order["count"] == 1
    assert order["address"] == ADDRESS  # 只保存规整后的三个字段
    assert order["contact"] is None
    assert order["pickupStore"] is None
    assert order["payDeadline"] == order["createdAt"] + 15 * 60 * 1000
    assert order["estimatedAt"] == order["createdAt"] + 40 * 60 * 1000
    assert order["items"][0]["unitPrice"] == 4600
    assert order["items"][0]["subtotal"] == 4600
    assert order["items"][0]["image"] == "/assets/dishes/foie.jpg"


def test_create_pickup_order_skips_address_and_min_order(client):
    order = client.post(
        "/api/orders",
        json={
            "cart": [{"dishId": "miso", "qty": 1}],
            "deliveryType": "pickup",
            "contact": {"name": "林先生", "phone": "13800138000"},
            "pickupTime": "12:00",
        },
    ).json()
    assert order["deliveryType"] == "pickup"
    assert order["address"] is None
    assert order["contact"] == {"name": "林先生", "phone": "13800138000"}
    assert order["pickupStore"]["name"] == "鮨 · 松本（国贸店）"
    assert order["pickupTime"] == "12:00"
    assert order["deliveryFee"] == 0
    assert order["totalAmount"] == 1200
    assert order["status"] == "PENDING_PAY"
    assert order["estimatedAt"] == order["createdAt"] + 20 * 60 * 1000


def test_pickup_contact_validation(client):
    res = client.post(
        "/api/orders",
        json={
            "cart": [{"dishId": "miso", "qty": 1}],
            "deliveryType": "pickup",
            "contact": {"name": "林先生", "phone": "138"},
            "pickupTime": "12:00",
        },
    )
    assert res.status_code == 400
    assert res.json()["detail"] == "请填写正确的 11 位联系手机号"

    # 未传取餐时间：必须选择取餐时间
    res = client.post("/api/orders", json={"cart": [{"dishId": "miso", "qty": 1}], "deliveryType": "pickup"})
    assert res.status_code == 400
    assert res.json()["detail"] == "请选择取餐时间"

    # 未传联系人时使用默认联系人
    order = client.post(
        "/api/orders",
        json={"cart": [{"dishId": "miso", "qty": 1}], "deliveryType": "pickup", "pickupTime": "尽快取餐（约 20 分钟）"},
    ).json()
    assert order["contact"] == {"name": "食客", "phone": ""}


def test_create_order_free_delivery_threshold(client):
    order = _create(client, [{"dishId": "sashimi-platter", "qty": 1}])
    assert order["deliveryFee"] == 0
    assert order["totalAmount"] == 6800


def test_server_recalculates_amounts_and_ignores_client_fields(client):
    cart = [
        {
            "dishId": "otoro",
            "selections": [{"groupId": "portion", "optionId": "p1"}],
            "qty": 2,
            "unitPrice": 1,
            "name": "伪造菜名",
            "specText": "伪造规格",
        }
    ]
    res = client.post(
        "/api/orders",
        json=_order_payload(cart, totalAmount=1, goodsAmount=1, remark="  " + "a" * 120),
    )
    order = res.json()
    assert order["goodsAmount"] == 3800 * 2
    assert order["deliveryFee"] == 0  # 7600 已满 68 元免配送
    assert order["totalAmount"] == 7600
    assert order["items"][0]["name"] == "蓝鳍大腹手握寿司"
    assert order["items"][0]["specText"] == "1 贯 / 少山葵"
    assert order["items"][0]["unitPrice"] == 3800
    assert order["items"][0]["subtotal"] == 7600
    assert order["remark"] == "a" * 100


def test_duplicate_lines_are_merged(client):
    order = _create(
        client,
        [{"dishId": "foie", "qty": 1}, {"dishId": "foie", "qty": 2}],
    )
    assert len(order["items"]) == 1
    assert order["items"][0]["qty"] == 3
    assert order["count"] == 3
    assert order["goodsAmount"] == 4600 * 3


def test_invalid_dish_or_option(client):
    res = client.post("/api/orders", json=_order_payload([{"dishId": "nope", "qty": 1}]))
    assert res.status_code == 400
    assert res.json()["detail"] == "菜品不存在"

    res = client.post(
        "/api/orders",
        json=_order_payload(
            [{"dishId": "otoro", "selections": [{"groupId": "portion", "optionId": "bad"}], "qty": 1}]
        ),
    )
    assert res.status_code == 400
    assert res.json()["detail"] == "规格选项不存在：规格"


def test_pay_idempotent_and_transaction_fields(client):
    order = _create(client, [{"dishId": "foie", "qty": 1}])
    res = client.post(f"/api/orders/{order['orderNo']}/pay")
    assert res.status_code == 200
    paid = res.json()
    assert paid["status"] == "PENDING_ACCEPT"
    assert paid["statusText"] == "待接单"
    assert paid["payChannel"] == "wechat"
    assert paid["transactionId"].startswith("MOCK")
    assert paid["paidAt"]
    assert paid["pickupCode"] is None  # 外卖单不生成取餐码

    again = client.post(f"/api/orders/{order['orderNo']}/pay").json()
    assert again["status"] == "PENDING_ACCEPT"
    assert again["transactionId"] == paid["transactionId"]


def test_pay_with_alipay_and_invalid_channel(client):
    order = _create(client, [{"dishId": "foie", "qty": 1}])
    res = client.post(f"/api/orders/{order['orderNo']}/pay", json={"channel": "alipay"})
    assert res.status_code == 200
    assert res.json()["payChannel"] == "alipay"

    other = _create(client, [{"dishId": "foie", "qty": 1}])
    res = client.post(f"/api/orders/{other['orderNo']}/pay", json={"channel": "cash"})
    assert res.status_code == 400
    assert res.json()["detail"] == "请选择支付方式"


def test_pay_simulate_fail_keeps_pending(client):
    order = _create(client, [{"dishId": "foie", "qty": 1}])
    res = client.post(f"/api/orders/{order['orderNo']}/pay", json={"simulateFail": True})
    assert res.status_code == 400
    assert "支付失败" in res.json()["detail"]
    still = client.get(f"/api/orders/{order['orderNo']}").json()
    assert still["status"] == "PENDING_PAY"
    assert still["transactionId"] is None
    # 重新支付仍可成功
    paid = client.post(f"/api/orders/{order['orderNo']}/pay").json()
    assert paid["status"] == "PENDING_ACCEPT"


def test_pickup_paid_status_text_and_pickup_code(client):
    order = client.post(
        "/api/orders",
        json={"cart": [{"dishId": "miso", "qty": 1}], "deliveryType": "pickup", "pickupTime": "12:00"},
    ).json()
    paid = client.post(f"/api/orders/{order['orderNo']}/pay").json()
    assert paid["status"] == "PENDING_ACCEPT"
    assert paid["statusText"] == "待接单"
    assert len(paid["pickupCode"]) == 4 and paid["pickupCode"].isdigit()


def test_pay_cancelled_or_closed_order(client, db):
    order = _create(client, [{"dishId": "foie", "qty": 1}])
    client.post(f"/api/orders/{order['orderNo']}/cancel")
    res = client.post(f"/api/orders/{order['orderNo']}/pay")
    assert res.status_code == 400
    assert res.json()["detail"] == "订单已取消，无法支付"

    timed = _create(client, [{"dishId": "foie", "qty": 1}])
    db.expire(timed["orderNo"], 1)
    res = client.post(f"/api/orders/{timed['orderNo']}/pay")
    assert res.status_code == 400
    assert res.json()["detail"] == "订单已取消，请重新下单"


def test_cancel_rules(client):
    order = _create(client, [{"dishId": "foie", "qty": 1}])
    cancelled = client.post(f"/api/orders/{order['orderNo']}/cancel").json()
    assert cancelled["status"] == "CANCELLED"
    assert cancelled["statusText"] == "已取消"
    assert cancelled["cancelledAt"]
    assert cancelled["cancelledBy"] == "user"
    assert cancelled["refundStatus"] == "none"

    again = client.post(f"/api/orders/{order['orderNo']}/cancel").json()
    assert again["status"] == "CANCELLED"

    res = client.post("/api/orders/SS000/cancel")
    assert res.status_code == 404
    assert res.json()["detail"] == "订单不存在"

    # 已支付待接单：可以取消，模拟原路退款
    paid_order = _create(client, [{"dishId": "foie", "qty": 1}])
    client.post(f"/api/orders/{paid_order['orderNo']}/pay")
    refunded = client.post(f"/api/orders/{paid_order['orderNo']}/cancel").json()
    assert refunded["status"] == "CANCELLED"
    assert refunded["refundStatus"] == "refunded"
    assert refunded["refundedAt"]

    # 制作中 / 待取餐：用户仍可取消，已支付订单模拟原路退款
    making_order = _create(client, [{"dishId": "foie", "qty": 1}])
    no = making_order["orderNo"]
    client.post(f"/api/orders/{no}/pay")
    client.post(f"/api/orders/{no}/transition", json={"toStatus": "MAKING"})
    cancelled_making = client.post(f"/api/orders/{no}/cancel").json()
    assert cancelled_making["status"] == "CANCELLED"
    assert cancelled_making["refundStatus"] == "refunded"

    pickup = client.post(
        "/api/orders",
        json={"cart": [{"dishId": "miso", "qty": 1}], "deliveryType": "pickup", "pickupTime": "12:00"},
    ).json()
    client.post(f"/api/orders/{pickup['orderNo']}/pay")
    client.post(f"/api/orders/{pickup['orderNo']}/transition", json={"toStatus": "MAKING"})
    client.post(f"/api/orders/{pickup['orderNo']}/transition", json={"toStatus": "WAITING_PICKUP"})
    cancelled_waiting = client.post(f"/api/orders/{pickup['orderNo']}/cancel").json()
    assert cancelled_waiting["status"] == "CANCELLED"
    assert cancelled_waiting["refundStatus"] == "refunded"

    # 配送中：用户不可取消
    delivering = _create(client, [{"dishId": "foie", "qty": 1}])
    client.post(f"/api/orders/{delivering['orderNo']}/pay")
    client.post(f"/api/orders/{delivering['orderNo']}/transition", json={"toStatus": "MAKING"})
    client.post(f"/api/orders/{delivering['orderNo']}/transition", json={"toStatus": "DELIVERING"})
    res = client.post(f"/api/orders/{delivering['orderNo']}/cancel")
    assert res.status_code == 400
    assert res.json()["detail"] == "当前订单状态无法取消，请联系商家"


def test_expired_order_closed_on_read(client, db):
    order = _create(client, [{"dishId": "foie", "qty": 1}])
    db.expire(order["orderNo"], 1700000000000)
    res = client.get(f"/api/orders/{order['orderNo']}")
    assert res.json()["status"] == "CLOSED"
    assert res.json()["statusText"] == "已取消"
    assert res.json()["closedAt"]

    res = client.post(f"/api/orders/{order['orderNo']}/cancel")
    assert res.status_code == 400
    assert res.json()["detail"] == "订单已取消"

    listed = client.get("/api/orders", params={"status": "closed"}).json()["orders"]
    assert any(o["orderNo"] == order["orderNo"] for o in listed)


def test_transition_state_machine(client):
    order = _create(client, [{"dishId": "foie", "qty": 1}])
    no = order["orderNo"]

    res = client.post(f"/api/orders/{no}/transition", json={"toStatus": "DELIVERING"})
    assert res.status_code == 400
    assert res.json()["detail"] == "订单状态不可由「待付款」变更为「配送中」"

    client.post(f"/api/orders/{no}/pay")  # 待接单
    res = client.post(f"/api/orders/{no}/transition", json={"toStatus": "DELIVERING"})
    assert res.status_code == 400
    assert res.json()["detail"] == "订单状态不可由「待接单」变更为「配送中」"

    making = client.post(f"/api/orders/{no}/transition", json={"toStatus": "MAKING"}).json()
    assert making["status"] == "MAKING"
    assert making["acceptedAt"]

    delivering = client.post(f"/api/orders/{no}/transition", json={"toStatus": "DELIVERING"}).json()
    assert delivering["status"] == "DELIVERING"
    assert delivering["deliveringAt"]

    completed = client.post(f"/api/orders/{no}/transition", json={"toStatus": "COMPLETED"}).json()
    assert completed["status"] == "COMPLETED"
    assert completed["completedAt"]

    # 终态幂等返回自身，但不能回退
    assert client.post(f"/api/orders/{no}/transition", json={"toStatus": "COMPLETED"}).json()["status"] == "COMPLETED"
    res = client.post(f"/api/orders/{no}/transition", json={"toStatus": "DELIVERING"})
    assert res.status_code == 400
    assert "订单状态不可由" in res.json()["detail"]

    res = client.post(f"/api/orders/{no}/transition", json={"toStatus": "UNKNOWN"})
    assert res.status_code == 400
    assert res.json()["detail"] == "未知的订单状态：UNKNOWN"

    res = client.post("/api/orders/SS000/transition", json={"toStatus": "COMPLETED"})
    assert res.status_code == 404


def test_pickup_cannot_deliver(client):
    order = client.post(
        "/api/orders",
        json={"cart": [{"dishId": "miso", "qty": 1}], "deliveryType": "pickup", "pickupTime": "12:00"},
    ).json()
    no = order["orderNo"]
    client.post(f"/api/orders/{no}/pay")
    res = client.post(f"/api/orders/{no}/transition", json={"toStatus": "DELIVERING"})
    assert res.status_code == 400
    assert res.json()["detail"] == "自提订单无需配送"
    client.post(f"/api/orders/{no}/transition", json={"toStatus": "MAKING"})
    res = client.post(f"/api/orders/{no}/transition", json={"toStatus": "DELIVERING"})
    assert res.status_code == 400
    assert res.json()["detail"] == "自提订单无需配送"
    waiting = client.post(f"/api/orders/{no}/transition", json={"toStatus": "WAITING_PICKUP"}).json()
    assert waiting["status"] == "WAITING_PICKUP"
    assert waiting["pickupReadyAt"]
    completed = client.post(f"/api/orders/{no}/transition", json={"toStatus": "COMPLETED"}).json()
    assert completed["status"] == "COMPLETED"


def test_delivery_cannot_wait_pickup(client):
    order = _create(client, [{"dishId": "foie", "qty": 1}])
    no = order["orderNo"]
    client.post(f"/api/orders/{no}/pay")
    client.post(f"/api/orders/{no}/transition", json={"toStatus": "MAKING"})
    res = client.post(f"/api/orders/{no}/transition", json={"toStatus": "WAITING_PICKUP"})
    assert res.status_code == 400
    assert res.json()["detail"] == "外卖订单请选择配送中"


def test_list_orders_sorted_desc_and_filter(client):
    first = _create(client, [{"dishId": "foie", "qty": 1}])
    second = client.post(
        "/api/orders",
        json={"cart": [{"dishId": "miso", "qty": 1}], "deliveryType": "pickup", "pickupTime": "12:00"},
    ).json()

    orders = client.get("/api/orders").json()["orders"]
    assert [o["orderNo"] for o in orders] == [second["orderNo"], first["orderNo"]]

    client.post(f"/api/orders/{first['orderNo']}/pay")
    active = client.get("/api/orders", params={"status": "active"}).json()["orders"]
    assert [o["orderNo"] for o in active] == [first["orderNo"]]
    awaiting = client.get("/api/orders", params={"status": "awaiting"}).json()["orders"]
    assert [o["orderNo"] for o in awaiting] == [first["orderNo"]]
    delivering = client.get("/api/orders", params={"status": "delivering"}).json()["orders"]
    assert delivering == []
    done = client.get("/api/orders", params={"status": "done"}).json()["orders"]
    assert done == []
    pending = client.get("/api/orders", params={"status": "pending"}).json()["orders"]
    assert [o["orderNo"] for o in pending] == [second["orderNo"]]


def test_get_unknown_order_404(client):
    res = client.get("/api/orders/SS000")
    assert res.status_code == 404
    assert res.json()["detail"] == "订单不存在"


def test_meta_and_menu(client):
    meta = client.get("/api/meta").json()
    assert meta["store"]["name"] == "鮨 · 松本"
    assert meta["store"]["fullName"] == "鮨 · 松本（国贸店）"
    assert meta["rules"]["minOrderAmount"] == 3000
    assert meta["payConfig"]["mode"] == "mock"
    assert [c["name"] for c in meta["payChannels"]] == ["微信支付", "支付宝"]
    assert len(meta["categories"]) == 7
    assert [c["name"] for c in meta["categories"]] == ["主厨推荐", "手握寿司", "刺身", "卷物", "手卷", "前菜", "饮品"]

    menu = client.get("/api/menu").json()
    assert len(menu["dishes"]) == 20
    otoro = next(d for d in menu["dishes"] if d["id"] == "otoro")
    assert otoro["name"] == "蓝鳍大腹手握寿司"
    assert otoro["price"] == 3800
    assert otoro["unitPriceDefault"] == 7600
    assert otoro["hasExtraPrice"] is True
    assert otoro["needsSpecSelection"] is True
    california = next(d for d in menu["dishes"] if d["id"] == "california")
    assert california["needsSpecSelection"] is False
    assert california["hasExtraPrice"] is False