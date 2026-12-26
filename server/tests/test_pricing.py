"""计价纯函数测试：规格默认项、加价累加、优惠券抵扣与起送/配送规则。"""
import pytest

from app import pricing
from app.data import get_dish_by_id
from app.errors import AppError


def test_calc_unit_price_no_spec():
    assert pricing.calc_unit_price(get_dish_by_id("california"), []) == 2600
    assert pricing.calc_unit_price(get_dish_by_id("miso"), []) == 1200


def test_calc_unit_price_uses_default_option():
    # 蓝鳍大腹手握寿司默认选中「2 贯」：3800 + 3800
    assert pricing.calc_unit_price(get_dish_by_id("otoro"), []) == 7600
    assert pricing.calc_unit_price(get_dish_by_id("foie"), []) == 4600


def test_calc_unit_price_extra_options_accumulate():
    otoro = get_dish_by_id("otoro")
    assert pricing.calc_unit_price(otoro, [{"groupId": "portion", "optionId": "p1"}]) == 3800
    price = pricing.calc_unit_price(
        otoro,
        [
            {"groupId": "portion", "optionId": "p3"},
            {"groupId": "note", "optionId": "no-soy"},
        ],
    )
    assert price == 3800 + 7600


def test_calc_unit_price_unknown_option_raises():
    with pytest.raises(AppError, match="规格选项不存在"):
        pricing.calc_unit_price(get_dish_by_id("otoro"), [{"groupId": "portion", "optionId": "not-exist"}])


def test_needs_spec_selection_and_has_extra_price():
    otoro = get_dish_by_id("otoro")
    miso = get_dish_by_id("miso")
    california = get_dish_by_id("california")
    assert pricing.needs_spec_selection(otoro) is True
    assert pricing.needs_spec_selection(miso) is False
    assert pricing.needs_spec_selection(california) is False
    assert pricing.has_extra_price(otoro) is True
    assert pricing.has_extra_price(miso) is False


def test_calc_order_amounts_empty_cart():
    a = pricing.calc_order_amounts([], "delivery")
    assert a["count"] == 0
    assert a["goodsAmount"] == 0
    assert a["deliveryFee"] == 0
    assert a["couponDiscount"] == 0
    assert a["totalAmount"] == 0
    assert a["canCheckout"] is False
    assert a["minOrderShortfall"] == 0


def test_calc_order_amounts_below_min_order():
    a = pricing.calc_order_amounts([{"unitPrice": 1800, "qty": 1}], "delivery")
    assert a["goodsAmount"] == 1800
    assert a["deliveryFee"] == 600
    assert a["packingFee"] == 0
    assert a["totalAmount"] == 2400
    assert a["minOrderShortfall"] == 1200
    assert a["canCheckout"] is False


def test_calc_order_amounts_delivery_fee_charged():
    a = pricing.calc_order_amounts([{"unitPrice": 3800, "qty": 1}], "delivery")
    assert a["goodsAmount"] == 3800
    assert a["deliveryFee"] == 600
    assert a["totalAmount"] == 4400
    assert a["minOrderShortfall"] == 0
    assert a["freeDelivery"] is False
    assert a["canCheckout"] is True


def test_calc_order_amounts_free_delivery_threshold():
    a = pricing.calc_order_amounts([{"unitPrice": 6800, "qty": 1}], "delivery")
    assert a["deliveryFee"] == 0
    assert a["freeDelivery"] is True
    assert a["totalAmount"] == 6800
    assert a["canCheckout"] is True


def test_calc_order_amounts_pickup():
    a = pricing.calc_order_amounts([{"unitPrice": 1800, "qty": 1}], "pickup")
    assert a["isDelivery"] is False
    assert a["deliveryFee"] == 0
    assert a["minOrderShortfall"] == 0
    assert a["totalAmount"] == 1800
    assert a["canCheckout"] is True


def test_calc_order_amounts_with_coupon():
    coupon = {"amount": 1200, "threshold": 12800}
    a = pricing.calc_order_amounts([{"unitPrice": 7600, "qty": 2}], "delivery", coupon)
    assert a["goodsAmount"] == 15200
    assert a["deliveryFee"] == 0
    assert a["couponDiscount"] == 1200
    assert a["totalAmount"] == 14000

    # 未达门槛不抵扣（3800 < 12800，未满 68 元收 6 元配送费）
    b = pricing.calc_order_amounts([{"unitPrice": 3800, "qty": 1}], "delivery", coupon)
    assert b["couponDiscount"] == 0
    assert b["deliveryFee"] == 600
    assert b["totalAmount"] == 3800 + 600