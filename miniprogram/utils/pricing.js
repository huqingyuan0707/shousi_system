// 计价工具（纯函数，金额单位为分）：规格默认选项、优惠券适用/门槛/抵扣、订单金额
const { RULES } = require('../config/rules');
const { DISHES } = require('../data/menu');

function getDishById(id) {
  return (
    DISHES.find(function (d) {
      return d.id === id;
    }) || null
  );
}

function formatYuanShort(fen) {
  const n = Math.round(Number(fen) || 0);
  if (n % 100 === 0) return String(n / 100);
  return String(Math.round(n) / 100);
}

function defaultOptionId(group) {
  const opts = (group && group.options) || [];
  if (!opts.length) return null;
  const wanted = group.defaultOptionId;
  if (wanted && opts.some(function (o) { return o.id === wanted; })) return wanted;
  return opts[0].id;
}

function needsSpecSelection(dish) {
  return (dish.specGroups || []).some(function (g) {
    return (g.options || []).length > 1;
  });
}

function hasExtraPrice(dish) {
  return (dish.specGroups || []).some(function (g) {
    return (g.options || []).some(function (o) {
      return (o.priceDelta || 0) > 0;
    });
  });
}

// 规格单价：基础价 + 各规格组所选选项加价；未传选项时取各组默认选项
function calcUnitPrice(dish, selections) {
  if (!dish) throw new Error('菜品不存在');
  let price = dish.price || 0;
  const selMap = {};
  (selections || []).forEach(function (s) {
    selMap[s.groupId] = s.optionId;
  });
  (dish.specGroups || []).forEach(function (group) {
    const opts = group.options || [];
    if (!opts.length) return;
    const chosenId = selMap[group.id] || (group.required === false ? null : defaultOptionId(group));
    if (!chosenId) return;
    const opt = opts.find(function (o) {
      return o.id === chosenId;
    });
    if (!opt) throw new Error('菜品「' + dish.name + '」规格选项不存在');
    price += opt.priceDelta || 0;
  });
  return price;
}

// 优惠券适用商品小计：限定分类时只累计该分类商品，否则为全部商品小计
function calcCouponApplicableAmount(cart, coupon) {
  const items = Array.isArray(cart) ? cart : [];
  const scope = coupon && coupon.scopeCategoryId;
  if (!scope) {
    return items.reduce(function (s, it) {
      return s + it.unitPrice * it.qty;
    }, 0);
  }
  let total = 0;
  items.forEach(function (it) {
    const dish = getDishById(it.dishId);
    if (dish && dish.categoryId === scope) total += it.unitPrice * it.qty;
  });
  return total;
}

// 券是否可用于当前商品：{ usable, reason }
function couponEligibility(coupon, cart) {
  if (!coupon) return { usable: false, reason: '优惠券不存在' };
  if (coupon.state === 'used') return { usable: false, reason: '已使用' };
  if (coupon.state === 'expired') return { usable: false, reason: '已过期' };
  const applicable = calcCouponApplicableAmount(cart, coupon);
  if (coupon.scopeCategoryId && applicable === 0) {
    return { usable: false, reason: '仅限「' + coupon.scope + '」商品使用' };
  }
  if (applicable < (coupon.threshold || 0)) {
    return { usable: false, reason: '还差 ¥' + formatYuanShort((coupon.threshold || 0) - applicable) + ' 可用' };
  }
  return { usable: true, reason: '' };
}

function calcCouponDiscount(coupon, goodsAmount, applicableAmount) {
  if (!coupon) return 0;
  const base = applicableAmount == null ? goodsAmount : applicableAmount;
  if (base < (coupon.threshold || 0)) return 0;
  return Math.min(coupon.amount || 0, base);
}

// 订单金额：商品小计、打包费、配送费、优惠、合计、起送差额、是否可结算
function calcOrderAmounts(cart, deliveryType, coupon) {
  const items = Array.isArray(cart) ? cart : [];
  const count = items.reduce(function (s, it) {
    return s + (it.qty || 0);
  }, 0);
  const goodsAmount = items.reduce(function (s, it) {
    return s + it.unitPrice * it.qty;
  }, 0);
  const packingFee = count * RULES.packingFeePerItem;
  const applicableAmount = coupon ? calcCouponApplicableAmount(items, coupon) : goodsAmount;
  const couponDiscount = calcCouponDiscount(coupon, goodsAmount, applicableAmount);

  const isDelivery = deliveryType !== 'pickup';
  let deliveryFee = 0;
  if (isDelivery && count > 0) {
    deliveryFee = goodsAmount >= RULES.freeDeliveryThreshold ? 0 : RULES.deliveryFee;
  }
  const totalAmount = Math.max(0, goodsAmount + packingFee + deliveryFee - couponDiscount);
  const minOrderShortfall =
    isDelivery && count > 0 && goodsAmount < RULES.minOrderAmount ? RULES.minOrderAmount - goodsAmount : 0;

  return {
    count: count,
    goodsAmount: goodsAmount,
    packingFee: packingFee,
    deliveryFee: deliveryFee,
    couponApplicableAmount: applicableAmount,
    couponDiscount: couponDiscount,
    totalAmount: totalAmount,
    isDelivery: isDelivery,
    freeDelivery: isDelivery && count > 0 && deliveryFee === 0,
    minOrderShortfall: minOrderShortfall,
    canCheckout: count > 0 && minOrderShortfall === 0
  };
}

module.exports = {
  getDishById,
  defaultOptionId,
  needsSpecSelection,
  hasExtraPrice,
  calcUnitPrice,
  calcCouponApplicableAmount,
  couponEligibility,
  calcCouponDiscount,
  calcOrderAmounts
};