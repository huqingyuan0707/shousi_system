"""地址接口测试：与 miniprogram/tests/address.test.js 的规则一一对应。"""
from .conftest import ADDRESS


def test_normalize_trims_fields():
    from app.services.address_service import normalize_address

    a = normalize_address({"name": " 张三 ", "phone": " 13800138000 ", "detail": " 朝阳区望京街道 1 号院 "})
    assert a == {"name": "张三", "phone": "13800138000", "detail": "朝阳区望京街道 1 号院"}


def test_create_first_address_is_default(client):
    res = client.post("/api/addresses", json=ADDRESS)
    assert res.status_code == 200
    addr = res.json()
    assert addr["id"].startswith("addr")
    assert addr["isDefault"] is True
    assert len(client.get("/api/addresses").json()["addresses"]) == 1


def test_validation_errors(client):
    res = client.post("/api/addresses", json={})
    assert res.status_code == 400
    assert res.json()["detail"] == "请填写收货人姓名"

    res = client.post("/api/addresses", json={"name": "张三", "phone": "12345", "detail": "详细地址五个字"})
    assert res.status_code == 400
    assert res.json()["detail"] == "请填写正确的 11 位手机号"

    res = client.post("/api/addresses", json={"name": "张三", "phone": "13800138000", "detail": "短"})
    assert res.status_code == 400
    assert res.json()["detail"] == "请填写完整的收货地址（不少于 5 个字）"


def test_new_default_unsets_others(client):
    first = client.post("/api/addresses", json=ADDRESS).json()
    second = client.post(
        "/api/addresses",
        json={"name": "李四", "phone": "13900139000", "detail": "海淀区中关村大街 2 号", "isDefault": True},
    ).json()

    items = client.get("/api/addresses").json()["addresses"]
    assert len(items) == 2
    assert next(a for a in items if a["id"] == first["id"])["isDefault"] is False
    assert next(a for a in items if a["id"] == second["id"])["isDefault"] is True


def test_edit_address(client):
    first = client.post("/api/addresses", json=ADDRESS).json()
    res = client.put(
        f"/api/addresses/{first['id']}",
        json={"name": "张三丰", "phone": "13800138001", "detail": "朝阳区阜通东大街 6 号院", "isDefault": True},
    )
    assert res.status_code == 200
    updated = res.json()
    assert updated["name"] == "张三丰"
    assert updated["detail"] == "朝阳区阜通东大街 6 号院"
    assert len(client.get("/api/addresses").json()["addresses"]) == 1


def test_edit_unknown_address_404(client):
    res = client.put(
        "/api/addresses/ghost",
        json={"name": "张三", "phone": "13800138000", "detail": "朝阳区望京街道 1 号院"},
    )
    assert res.status_code == 404
    assert res.json()["detail"] == "地址不存在"


def test_delete_default_promotes_first_remaining(client):
    a = client.post("/api/addresses", json=ADDRESS).json()
    b = client.post(
        "/api/addresses",
        json={"name": "李四", "phone": "13900139000", "detail": "海淀区中关村大街 2 号"},
    ).json()
    assert b["isDefault"] is False

    after = client.delete(f"/api/addresses/{a['id']}").json()["addresses"]
    assert len(after) == 1
    assert after[0]["id"] == b["id"]
    assert after[0]["isDefault"] is True


def test_delete_non_default_and_idempotent(client):
    a = client.post("/api/addresses", json=ADDRESS).json()
    b = client.post(
        "/api/addresses",
        json={"name": "李四", "phone": "13900139000", "detail": "海淀区中关村大街 2 号"},
    ).json()
    after = client.delete(f"/api/addresses/{b['id']}").json()["addresses"]
    assert len(after) == 1 and after[0]["id"] == a["id"] and after[0]["isDefault"] is True

    # 删除不存在的地址幂等：不报错，列表不变
    res = client.delete("/api/addresses/ghost")
    assert res.status_code == 200
    assert len(res.json()["addresses"]) == 1