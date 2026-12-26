"""信息架构改造新增能力测试：库存/下架/售罄、取餐时间、门店配送限制、拒单退款、评价、售后、收藏、个人中心。"""
from .conftest import ADDRESS


def _order_payload(cart, **extra):
    payload = {"cart": cart, "deliveryType": "delivery", "address": ADDRESS}
    payload.update(extra)
    return payload


def _create(client, cart, **extra):
    res = client.post("/api/orders", json=_order_payload(cart, **extra))
    assert res.status_code == 200, res.text
    return res.json()


def _pickup(client, cart, **extra):
    payload = {"cart": cart, "deliveryType": "pickup", "pickupTime": "尽快取餐（约 20 分钟）"}
    payload.update(extra)
    res = client.post("/api/orders", json=payload)
    assert res.status_code == 200, res.text
    return res.json()


def _to_completed(client, order_no, pickup=False):
    client.post(f"/api/orders/{order_no}/pay")
    client.post(f"/api/orders/{order_no}/transition", json={"toStatus": "MAKING"})
    client.post(
        f"/api/orders/{order_no}/transition",
        json={"toStatus": "WAITING_PICKUP" if pickup else "DELIVERING"},
    )
    return client.post(f"/api/orders/{order_no}/transition", json={"toStatus": "COMPLETED"}).json()


# ---------- 库存 / 售罄 / 下架 ----------
def test_sold_out_and_off_sale_dish_cannot_order(client):
    res = client.post("/api/orders", json=_order_payload([{"dishId": "uni", "qty": 1}]))
    assert res.status_code == 400
    assert res.json()["detail"] == "商品「海胆军舰卷」已售罄"

    res = client.post("/api/orders", json=_order_payload([{"dishId": "tamago", "qty": 2}]))
    assert res.status_code == 400
    assert res.json()["detail"] == "商品「玉子烧手握」已下架"


def test_stock_insufficient_and_deduct_restore(client):
    # ramune 默认库存 6 份
    res = client.post("/api/orders", json=_order_payload([{"dishId": "ramune", "qty": 7}]))
    assert res.status_code == 400
    assert res.json()["detail"] == "「波子汽水」库存不足，仅剩 6 份"

    order = _create(client, [{"dishId": "ramune", "qty": 2}, {"dishId": "foie", "qty": 1}])
    menu = client.get("/api/menu").json()
    ramune = next(d for d in menu["dishes"] if d["id"] == "ramune")
    assert ramune["stockRemaining"] == 4
    assert ramune["soldOut"] is False
    uni = next(d for d in menu["dishes"] if d["id"] == "uni")
    assert uni["soldOut"] is True
    tamago = next(d for d in menu["dishes"] if d["id"] == "tamago")
    assert tamago["onSale"] is False

    # 取消后库存回补
    client.post(f"/api/orders/{order['orderNo']}/cancel")
    menu = client.get("/api/menu").json()
    ramune = next(d for d in menu["dishes"] if d["id"] == "ramune")
    assert ramune["stockRemaining"] == 6


def test_stock_restored_on_timeout_close(client, db):
    order = _create(client, [{"dishId": "ramune", "qty": 3}])
    db.expire(order["orderNo"], 1)
    assert client.get(f"/api/orders/{order['orderNo']}").json()["status"] == "CLOSED"
    menu = client.get("/api/menu").json()
    assert next(d for d in menu["dishes"] if d["id"] == "ramune")["stockRemaining"] == 6


# ---------- 门店 / 取餐时间 ----------
def test_store_delivery_restriction_and_pickup_store(client):
    res = client.post(
        "/api/orders",
        json=_order_payload([{"dishId": "foie", "qty": 1}], storeId="wangjing"),
    )
    assert res.status_code == 400
    assert res.json()["detail"] == "当前门店不支持配送，请切换门店或选择到店自取"

    order = _pickup(client, [{"dishId": "miso", "qty": 1}], storeId="wangjing")
    assert order["storeId"] == "wangjing"
    assert order["pickupStore"]["name"] == "鮨 · 松本（望京店）"
    assert order["estimatedAt"] == order["createdAt"] + 25 * 60 * 1000

    res = client.post(
        "/api/orders",
        json={"cart": [{"dishId": "miso", "qty": 1}], "deliveryType": "pickup", "pickupTime": "12:00", "storeId": "nope"},
    )
    assert res.status_code == 400
    assert res.json()["detail"] == "门店不存在"


def test_delivery_time_saved(client):
    order = _create(client, [{"dishId": "foie", "qty": 1}], deliveryTime="12:30-13:00")
    assert order["deliveryTime"] == "12:30-13:00"
    assert order["pickupTime"] is None
    default = _create(client, [{"dishId": "foie", "qty": 1}])
    assert default["deliveryTime"] == "尽快送达"


# ---------- 拒单 / 退款 / 券与库存回退 ----------
def test_reject_order_and_refund(client):
    order = _create(
        client,
        [{"dishId": "otoro", "selections": [{"groupId": "portion", "optionId": "p2"}], "qty": 2}, {"dishId": "ramune", "qty": 2}],
        couponId="c128",
    )
    no = order["orderNo"]
    client.post(f"/api/orders/{no}/pay")

    res = client.post(f"/api/orders/{no}/reject", json={"reason": "  "})
    assert res.status_code == 400
    assert res.json()["detail"] == "请填写拒单原因"

    rejected = client.post(f"/api/orders/{no}/reject", json={"reason": "食材售罄"}).json()
    assert rejected["status"] == "CANCELLED"
    assert rejected["cancelledBy"] == "merchant"
    assert rejected["cancelReason"] == "食材售罄"
    assert rejected["refundStatus"] == "refunded"
    assert rejected["refundStatusText"] == "已原路退款"
    assert rejected["refundedAt"]

    # 优惠券退回、库存回补
    assert client.get("/api/coupons").json()["counts"]["available"] == 2
    menu = client.get("/api/menu").json()
    assert next(d for d in menu["dishes"] if d["id"] == "ramune")["stockRemaining"] == 6


def test_cancel_paid_order_releases_coupon(client):
    order = _create(client, [{"dishId": "otoro", "selections": [{"groupId": "portion", "optionId": "p2"}], "qty": 2}], couponId="c128")
    no = order["orderNo"]
    client.post(f"/api/orders/{no}/pay")
    cancelled = client.post(f"/api/orders/{no}/cancel", json={"reason": "临时有事"}).json()
    assert cancelled["cancelReason"] == "临时有事"
    assert cancelled["refundStatus"] == "refunded"
    assert client.get("/api/coupons").json()["counts"] == {"available": 2, "used": 0, "expired": 1}


# ---------- 评价 ----------
def test_review_rules(client):
    order = _create(client, [{"dishId": "foie", "qty": 1}])
    no = order["orderNo"]
    res = client.post(f"/api/orders/{no}/review", json={"rating": 5})
    assert res.status_code == 400
    assert res.json()["detail"] == "订单完成后才能评价"

    client.post(f"/api/orders/{no}/pay")
    client.post(f"/api/orders/{no}/transition", json={"toStatus": "MAKING"})
    client.post(f"/api/orders/{no}/transition", json={"toStatus": "DELIVERING"})
    client.post(f"/api/orders/{no}/transition", json={"toStatus": "COMPLETED"})

    res = client.post(f"/api/orders/{no}/review", json={"rating": 0})
    assert res.status_code == 400
    assert "1-5 星" in res.json()["detail"]

    reviewed = client.post(
        f"/api/orders/{no}/review",
        json={"rating": 5, "taste": 5, "packaging": 4, "service": 4, "content": " 很新鲜 ", "images": ["a.jpg", "b.jpg", "c.jpg", "d.jpg"], "anonymous": True},
    ).json()
    assert reviewed["reviewed"] is True
    assert reviewed["review"]["rating"] == 5
    assert reviewed["review"]["content"] == "很新鲜"
    assert len(reviewed["review"]["images"]) == 3
    assert reviewed["review"]["anonymous"] is True

    res = client.post(f"/api/orders/{no}/review", json={"rating": 5})
    assert res.status_code == 400
    assert res.json()["detail"] == "该订单已评价"


# ---------- 售后 ----------
def test_after_sale_rules(client):
    order = _create(client, [{"dishId": "foie", "qty": 1}])
    no = order["orderNo"]
    res = client.post(f"/api/orders/{no}/after-sale", json={"reason": "x"})
    assert res.status_code == 400
    assert res.json()["detail"] == "订单完成后才能申请售后"

    client.post(f"/api/orders/{no}/pay")
    res = client.post(f"/api/orders/{no}/after-sale", json={"reason": "少送一份"})
    assert res.status_code == 400
    assert res.json()["detail"] == "订单完成后才能申请售后"

    _to_completed(client, no)
    res = client.post(f"/api/orders/{no}/after-sale", json={"reason": "  "})
    assert res.status_code == 400
    assert res.json()["detail"] == "请填写售后原因"

    applied = client.post(f"/api/orders/{no}/after-sale", json={"type": "仅退款", "reason": "少送一份"}).json()
    assert applied["afterSale"]["status"] == "pending"
    assert applied["afterSale"]["progressText"] == "商家审核中"

    res = client.post(f"/api/orders/{no}/after-sale", json={"reason": "再次申请"})
    assert res.status_code == 400
    assert res.json()["detail"] == "售后审核中，请勿重复申请"


# ---------- 收藏 / 个人中心 ----------
def test_favorites_and_profile(client):
    data = client.get("/api/favorites").json()
    assert data["favorites"] == []

    added = client.post("/api/favorites", json={"dishId": "otoro"}).json()
    assert added["favorites"] == ["otoro"]
    assert added["dishes"][0]["name"] == "蓝鳍大腹手握寿司"
    assert added["dishes"][0]["favorite"] is True

    menu = client.get("/api/menu").json()
    assert menu["favorites"] == ["otoro"]
    assert next(d for d in menu["dishes"] if d["id"] == "otoro")["favorite"] is True

    res = client.post("/api/favorites", json={"dishId": "nope"})
    assert res.status_code == 400
    assert res.json()["detail"] == "菜品不存在"

    profile = client.get("/api/profile").json()
    assert profile["nickname"] == "食客"
    assert profile["stats"]["favoriteCount"] == 1
    assert profile["couponCounts"] == {"available": 2, "used": 0, "expired": 1}

    updated = client.put("/api/profile", json={"nickname": "寿司达人"}).json()
    assert updated["nickname"] == "寿司达人"

    removed = client.delete("/api/favorites/otoro").json()
    assert removed["favorites"] == []