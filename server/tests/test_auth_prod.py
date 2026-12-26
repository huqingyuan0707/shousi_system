"""生产化能力：登录、用户隔离、营业时间、分页、商家权限、支付回调。"""
from datetime import datetime

from app import clock

from .conftest import ADDRESS


def test_login_required_for_orders(raw_client):
    res = raw_client.get("/api/orders")
    assert res.status_code == 401
    assert res.json()["detail"] == "请先登录"


def test_user_isolation(raw_client):
    a = raw_client.post("/api/auth/login", json={"nickname": "用户甲"}).json()["token"]
    b = raw_client.post("/api/auth/login", json={"nickname": "用户乙"}).json()["token"]
    created = raw_client.post(
        "/api/orders",
        headers={"Authorization": "Bearer " + a},
        json={"cart": [{"dishId": "foie", "qty": 1}], "deliveryType": "delivery", "address": ADDRESS},
    )
    assert created.status_code == 200, created.text
    order_no = created.json()["orderNo"]
    listed = raw_client.get("/api/orders", headers={"Authorization": "Bearer " + b}).json()["orders"]
    assert listed == []
    hidden = raw_client.get("/api/orders/" + order_no, headers={"Authorization": "Bearer " + b})
    assert hidden.status_code == 404


def test_merchant_required_for_transition(client):
    order = client.post(
        "/api/orders",
        json={"cart": [{"dishId": "foie", "qty": 1}], "deliveryType": "delivery", "address": ADDRESS},
    ).json()
    client.post(f"/api/orders/{order['orderNo']}/pay")
    # 普通用户 token 不能流转
    res = client._client.post(
        f"/api/orders/{order['orderNo']}/transition",
        headers={"Authorization": "Bearer " + client.token},
        json={"toStatus": "MAKING"},
    )
    assert res.status_code == 403


def test_closed_store_cannot_order(client):
    clock.freeze(int(datetime(2026, 12, 26, 22, 0, 0).timestamp() * 1000))
    res = client.post(
        "/api/orders",
        json={"cart": [{"dishId": "foie", "qty": 1}], "deliveryType": "delivery", "address": ADDRESS},
    )
    assert res.status_code == 400
    assert "打烊" in res.json()["detail"]


def test_orders_pagination(client):
    for _ in range(3):
        client.post(
            "/api/orders",
            json={"cart": [{"dishId": "miso", "qty": 1}], "deliveryType": "pickup", "pickupTime": "12:00"},
        )
    page1 = client.get("/api/orders", params={"page": 1, "pageSize": 2}).json()
    assert len(page1["orders"]) == 2
    assert page1["hasMore"] is True
    page2 = client.get("/api/orders", params={"page": 2, "pageSize": 2}).json()
    assert len(page2["orders"]) == 1
    assert page2["hasMore"] is False


def test_pay_notify_marks_paid(client, raw_client):
    order = client.post(
        "/api/orders",
        json={"cart": [{"dishId": "foie", "qty": 1}], "deliveryType": "delivery", "address": ADDRESS},
    ).json()
    res = raw_client.post(
        "/api/pay/wechat/notify",
        json={"orderNo": order["orderNo"], "amount": order["totalAmount"], "transactionId": "WX123", "success": True},
    )
    assert res.status_code == 200
    paid = client.get(f"/api/orders/{order['orderNo']}").json()
    assert paid["status"] == "PENDING_ACCEPT"
    assert paid["transactionId"] == "WX123"


def test_ready_and_health(raw_client):
    assert raw_client.get("/api/health").json()["status"] == "ok"
    ready = raw_client.get("/api/ready").json()
    assert ready["status"] == "ready"
