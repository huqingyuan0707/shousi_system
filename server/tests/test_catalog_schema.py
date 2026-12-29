"""目录字段落库、启动 seed 不覆盖、静态菜品图。"""
from app.models import Dish, Order
from app.seed import seed_all


def test_dish_and_order_use_columns(client, app):
    menu = client.get("/api/menu").json()
    otoro = next(d for d in menu["dishes"] if d["id"] == "otoro")
    assert otoro["name"]
    assert otoro["specGroups"]

    db = app.state.session_factory()
    try:
        row = db.get(Dish, "otoro")
        assert row.name == otoro["name"]
        assert row.price == otoro["price"]
        assert row.spec_groups
        assert row.payload is None
    finally:
        db.close()

    created = client.post(
        "/api/orders",
        json={"cart": [{"dishId": "foie", "qty": 1}], "deliveryType": "delivery", "address": {"name": "张三", "phone": "13800138000", "detail": "朝阳区望京街道 1 号院"}},
    ).json()
    db = app.state.session_factory()
    try:
        order = db.get(Order, created["orderNo"])
        assert order.goods_amount == created["goodsAmount"]
        assert order.total_amount == created["totalAmount"]
        assert order.items
        assert order.payload is None
    finally:
        db.close()


def test_seed_does_not_overwrite_existing_catalog(client, app):
    db = app.state.session_factory()
    try:
        row = db.get(Dish, "miso")
        row.price = 1234
        row.name = "改过的味噌汤"
        db.commit()
        seed_all(db)
        db.refresh(row)
        assert row.price == 1234
        assert row.name == "改过的味噌汤"
    finally:
        db.close()

    menu = client.get("/api/menu").json()
    miso = next(d for d in menu["dishes"] if d["id"] == "miso")
    assert miso["price"] == 1234
    assert miso["name"] == "改过的味噌汤"


def test_dish_assets_are_served(raw_client):
    res = raw_client.get("/assets/dishes/otoro.jpg")
    assert res.status_code == 200
    assert res.headers["content-type"].startswith("image/")
    assert len(res.content) > 100
