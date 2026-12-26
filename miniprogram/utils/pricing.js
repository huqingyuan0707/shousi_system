// 计价规则（纯函数，金额单位为分）
const { RULES } = require('../config/rules');

// 判断菜品是否需要弹出规格选择（任一规格组存在多个选项即需要）
function needsSpecSelection(dish) {
  return (dish.specGroups || []).some(function (g) {
    return (g.options || []).length > 1;
  });
}

// 判断菜品是否存在加价规格（用于「¥xx 起」展示）
function hasExtraPrice(dish) {
  return (dish.specGroups || []).some(function (g) {
    return (g.options || []).some(function (o) {
      return (o.priceDelta || 0) > 0;
    });
  });
}

// 计算规格单价：基础价 + 各规格组所选选项加价；未传选项时取各组第一个选项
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
    const chosenId = selMap[group.id] || (group.required === false ? null : opts[0].id);
    if (!chosenId) return;
    const opt = opts.find(function (o) {
      return o.id === chosenId;
    });
    if (!opt) throw new Error('菜品「' + dish.name + '」规格选项不存在');
    price += opt.priceDelta || 0;
  });
  return price;
}

// 计算订单金额：商品小计、打包费、配送费、合计、起送差额、是否可结算
function calcOrderAmounts(cart, deliveryType) {
  const items = Array.isArray(cart) ? cart : [];
  const count = items.reduce(function (s, it) {
    return s + (it.qty || 0);
  }, 0);
  const goodsAmount = items.reduce(function (s, it) {
    return s + it.unitPrice * it.qty;
  }, 0);
  const packingFee = count * RULES.packingFeePerItem;

  const isDelivery = deliveryType !== 'pickup';
  let deliveryFee = 0;
  if (isDelivery && count > 0) {
    deliveryFee = goodsAmount >= RULES.freeDeliveryThreshold ? 0 : RULES.deliveryFee;
  }
  const totalAmount = goodsAmount + packingFee + deliveryFee;
  const minOrderShortfall =
    isDelivery && count > 0 && goodsAmount < RULES.minOrderAmount
      ? RULES.minOrderAmount - goodsAmount
      : 0;

  return {
    count: count,
    goodsAmount: goodsAmount,
    packingFee: packingFee,
    deliveryFee: deliveryFee,
    totalAmount: totalAmount,
    isDelivery: isDelivery,
    freeDelivery: isDelivery && count > 0 && deliveryFee === 0,
    minOrderShortfall: minOrderShortfall,
    canCheckout: count > 0 && minOrderShortfall === 0
  };
}

module.exports = { needsSpecSelection, hasExtraPrice, calcUnitPrice, calcOrderAmounts };