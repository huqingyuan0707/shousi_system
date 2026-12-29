"""商家后台：概览、订单详情、取餐核销。"""
from .conftest import ADDRESS


def test_admin_stats_and_order_detail(client):
    order = client.post(
        "/api/orders",
        json={"cart": [{"dishId": "foie", "qty": 1}], "deliveryType": "delivery", "address": ADDRESS},
    ).json()
    client.post(f"/api/orders/{order['orderNo']}/pay")
    stats = client.get("/api/admin/stats", merchant=True).json()
    assert stats["todayOrderCount"] >= 1
    assert stats["counts"]["pendingAccept"] >= 1
    detail = client.get(f"/api/admin/orders/{order['orderNo']}", merchant=True).json()
    assert detail["orderNo"] == order["orderNo"]
    assert detail["status"] == "PENDING_ACCEPT"


def test_admin_pickup_verify(client):
    order = client.post(
        "/api/orders",
        json={"cart": [{"dishId": "miso", "qty": 1}], "deliveryType": "pickup", "pickupTime": "12:00"},
    ).json()
    paid = client.post(f"/api/orders/{order['orderNo']}/pay").json()
    client.post(f"/api/admin/orders/{order['orderNo']}/transition", json={"toStatus": "MAKING"}, merchant=True)
    ready = client.post(f"/api/admin/orders/{order['orderNo']}/transition", json={"toStatus": "WAITING_PICKUP"}, merchant=True).json()
    assert ready["pickupCode"]
    done = client.post("/api/admin/pickup/verify", json={"pickupCode": ready["pickupCode"]}, merchant=True).json()
    assert done["status"] == "COMPLETED"
    assert paid["orderNo"] == order["orderNo"]


def test_user_cannot_read_admin_stats(client):
    res = client.get("/api/admin/stats")
    assert res.status_code == 403
