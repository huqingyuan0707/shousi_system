"""优惠券接口与核销测试：列表、状态筛选、下单抵扣、核销、取消/超时退回。"""
from .conftest import ADDRESS


def _create(client, cart, **extra):
    payload = {"cart": cart, "deliveryType": "delivery", "address": ADDRESS}
    payload.update(extra)
    res = client.post("/api/orders", json=payload)
    assert res.status_code == 200, res.text
    return res.json()


def test_coupon_list_and_counts(client):
    data = client.get("/api/coupons").json()
    assert data["counts"] == {"available": 2, "used": 0, "expired": 1}
    assert len(data["coupons"]) == 3
    c128 = next(c for c in data["coupons"] if c["id"] == "c128")
    assert c128["state"] == "available"
    assert c128["amount"] == 1200
    assert c128["thresholdText"] == "满 128 元可用"

    available = client.get("/api/coupons", params={"status": "available"}).json()["coupons"]
    assert [c["id"] for c in available] == ["c128", "c68"]
    used = client.get("/api/coupons", params={"status": "used"}).json()["coupons"]
    assert used == []
    expired = client.get("/api/coupons", params={"status": "expired"}).json()["coupons"]
    assert [c["id"] for c in expired] == ["c100"]


def test_coupon_applied_when_creating_order(client):
    # 蓝鳍大腹手握寿司 2 贯 ×2 = 15200，满足满 128 减 12
    order = _create(
        client,
        [{"dishId": "otoro", "selections": [{"groupId": "portion", "optionId": "p2"}], "qty": 2}],
        couponId="c128",
    )
    assert order["goodsAmount"] == 15200
    assert order["couponId"] == "c128"
    assert order["couponTitle"] == "满 128 减 12"
    assert order["couponDiscount"] == 1200
    assert order["deliveryFee"] == 0  # 已满 68 免配送
    assert order["totalAmount"] == 14000

    counts = client.get("/api/coupons").json()["counts"]
    assert counts == {"available": 1, "used": 1, "expired": 1}
    used = client.get("/api/coupons", params={"status": "used"}).json()["coupons"]
    assert [c["id"] for c in used] == ["c128"]
    assert used[0]["orderNo"] == order["orderNo"]


def test_coupon_released_on_cancel_and_timeout(client, db):
    order = _create(
        client,
        [{"dishId": "otoro", "selections": [{"groupId": "portion", "optionId": "p2"}], "qty": 2}],
        couponId="c128",
    )
    assert client.get("/api/coupons").json()["counts"]["used"] == 1
    client.post(f"/api/orders/{order['orderNo']}/cancel")
    assert client.get("/api/coupons").json()["counts"] == {"available": 2, "used": 0, "expired": 1}

    second = _create(
        client,
        [{"dishId": "otoro", "selections": [{"groupId": "portion", "optionId": "p2"}], "qty": 2}],
        couponId="c128",
    )
    with db.transaction() as data:
        for o in data["orders"]:
            if o["orderNo"] == second["orderNo"]:
                o["payDeadline"] = 1
    assert client.get(f"/api/orders/{second['orderNo']}").json()["status"] == "CLOSED"
    assert client.get("/api/coupons").json()["counts"] == {"available": 2, "used": 0, "expired": 1}


def test_coupon_validation_errors(client):
    # 门槛不足：鹅肝手握 4600 < 12800
    res = client.post(
        "/api/orders",
        json={"cart": [{"dishId": "foie", "qty": 1}], "deliveryType": "delivery", "address": ADDRESS, "couponId": "c128"},
    )
    assert res.status_code == 400
    assert res.json()["detail"] == "未达到优惠券使用门槛（满 128 元可用）"

    # 已过期
    res = client.post(
        "/api/orders",
        json={"cart": [{"dishId": "foie", "qty": 1}], "deliveryType": "delivery", "address": ADDRESS, "couponId": "c100"},
    )
    assert res.status_code == 400
    assert res.json()["detail"] == "优惠券已过期"

    # 不存在
    res = client.post(
        "/api/orders",
        json={"cart": [{"dishId": "foie", "qty": 1}], "deliveryType": "delivery", "address": ADDRESS, "couponId": "nope"},
    )
    assert res.status_code == 400
    assert res.json()["detail"] == "优惠券不存在"


def test_used_coupon_cannot_be_reused(client):
    _create(
        client,
        [{"dishId": "otoro", "selections": [{"groupId": "portion", "optionId": "p2"}], "qty": 2}],
        couponId="c128",
    )
    res = client.post(
        "/api/orders",
        json={
            "cart": [{"dishId": "otoro", "selections": [{"groupId": "portion", "optionId": "p2"}], "qty": 2}],
            "deliveryType": "delivery",
            "address": ADDRESS,
            "couponId": "c128",
        },
    )
    assert res.status_code == 400
    assert res.json()["detail"] == "优惠券已使用"


def test_smaller_coupon_threshold(client):
    # 三文鱼手握寿司 2800 ×3 = 8400 满足满 68 减 6（不满足满 128）
    order = _create(
        client,
        [{"dishId": "salmon-nigiri", "qty": 3}],
        couponId="c68",
    )
    assert order["goodsAmount"] == 8400
    assert order["couponDiscount"] == 600
    assert order["deliveryFee"] == 0
    assert order["totalAmount"] == 7800