// 购物车与计价（前端展示用，与后端 pricing.py / cart.py 规则一致）
// 购物车保存在浏览器 localStorage；下单时只把菜品/规格/数量/优惠券发给后端，由后端重新计价与校验库存。

import { formatMoney } from './format.js';

let RULES = null;
const CART_KEY = 'shousi:web:cart:v3';

export function init(rules) {
  RULES = rules;
}

export function getRules() {
  return RULES;
}

export function clampQty(qty) {
  const n = Math.floor(Number(qty) || 0);
  return Math.max(1, Math.min(RULES.maxQtyPerItem, n));
}

export function defaultOptionId(group) {
  const opts = group.options || [];
  if (!opts.length) return null;
  const wanted = group.defaultOptionId;
  if (wanted && opts.some((o) => o.id === wanted)) return wanted;
  return opts[0].id;
}

export function calcUnitPrice(dish, selections) {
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

export function normalizeSelections(dish, selections) {
  const input = Array.isArray(selections) ? selections : [];
  const result = [];
  (dish.specGroups || []).forEach(function (group) {
    const opts = group.options || [];
    if (!opts.length) return;
    const picked = input.find(function (s) {
      return s.groupId === group.id;
    });
    const optionId = picked ? picked.optionId : defaultOptionId(group);
    const opt = opts.find(function (o) {
      return o.id === optionId;
    });
    if (!opt) throw new Error('规格选项不存在：' + group.name);
    result.push({ groupId: group.id, groupName: group.name, optionId: opt.id, optionName: opt.name });
  });
  return result;
}

export function buildKey(dishId, selections) {
  const suffix = (selections || [])
    .map(function (s) {
      return s.groupId + ':' + s.optionId;
    })
    .join('|');
  return suffix ? dishId + '#' + suffix : dishId;
}

export function buildSpecText(selections) {
  if (!selections || !selections.length) return '默认规格';
  return selections
    .map(function (s) {
      return s.optionName;
    })
    .join(' / ');
}

export function createCartItem(dish, selections, qty) {
  if (!dish) throw new Error('菜品不存在');
  const normalized = normalizeSelections(dish, selections);
  const unitPrice = calcUnitPrice(dish, normalized);
  return {
    key: buildKey(dish.id, normalized),
    dishId: dish.id,
    name: dish.name,
    image: dish.image || '',
    selections: normalized,
    specText: buildSpecText(normalized),
    unitPrice: unitPrice,
    qty: clampQty(qty == null ? 1 : qty),
    checked: true,
  };
}

export function addItem(cart, item) {
  const list = (cart || []).map(function (i) {
    return Object.assign({}, i);
  });
  const idx = list.findIndex(function (i) {
    return i.key === item.key;
  });
  if (idx >= 0) {
    list[idx] = Object.assign({}, list[idx], {
      name: item.name,
      image: item.image,
      specText: item.specText,
      selections: item.selections,
      unitPrice: item.unitPrice,
      qty: Math.min(RULES.maxQtyPerItem, list[idx].qty + item.qty),
      checked: list[idx].checked !== false,
    });
  } else {
    list.push(Object.assign({ checked: true }, item, { qty: clampQty(item.qty) }));
  }
  return list;
}

export function removeItem(cart, key) {
  return (cart || []).filter(function (i) {
    return i.key !== key;
  });
}

export function removeItems(cart, keys) {
  const set = {};
  (keys || []).forEach(function (k) {
    set[k] = true;
  });
  return (cart || []).filter(function (i) {
    return !set[i.key];
  });
}

export function setQty(cart, key, qty) {
  const n = Math.floor(Number(qty) || 0);
  if (n <= 0) return removeItem(cart, key);
  return (cart || []).map(function (i) {
    if (i.key !== key) return i;
    return Object.assign({}, i, { qty: Math.min(RULES.maxQtyPerItem, n) });
  });
}

export function updateQty(cart, key, delta) {
  const cur = (cart || []).find(function (i) {
    return i.key === key;
  });
  if (!cur) return (cart || []).slice();
  return setQty(cart, key, cur.qty + delta);
}

export function setChecked(cart, key, checked) {
  return (cart || []).map(function (i) {
    if (i.key !== key) return i;
    return Object.assign({}, i, { checked: !!checked });
  });
}

export function setAllChecked(cart, checked, validKeys) {
  return (cart || []).map(function (i) {
    if (validKeys && !validKeys[i.key]) return i;
    return Object.assign({}, i, { checked: !!checked });
  });
}

export function countQty(cart) {
  return (cart || []).reduce(function (s, i) {
    return s + (i.qty || 0);
  }, 0);
}

export function countDish(cart, dishId) {
  return (cart || [])
    .filter(function (i) {
      return i.dishId === dishId;
    })
    .reduce(function (s, i) {
      return s + (i.qty || 0);
    }, 0);
}

export function checkedItems(cart) {
  return (cart || []).filter(function (i) {
    return i.checked !== false;
  });
}

export function itemInvalidText(item, dish) {
  if (!dish || dish.onSale === false) return '商品已下架';
  if (dish.soldOut || (dish.stockRemaining != null && dish.stockRemaining <= 0)) return '商品已售罄';
  if (dish.stockRemaining != null && item.qty > dish.stockRemaining) return '库存不足，仅剩 ' + dish.stockRemaining + ' 份';
  return '';
}

export function persistInvalidUnchecked(dishById) {
  const cart = loadCart();
  let changed = false;
  const next = cart.map(function (it) {
    const dish = dishById ? dishById(it.dishId) : null;
    if (itemInvalidText(it, dish) && it.checked !== false) {
      changed = true;
      return Object.assign({}, it, { checked: false });
    }
    return it;
  });
  if (changed) saveCart(next);
  return next;
}

export function settleableItems(cart, dishById) {
  return checkedItems(cart || loadCart()).filter(function (it) {
    const dish = dishById ? dishById(it.dishId) : null;
    return !itemInvalidText(it, dish);
  });
}

// ---------- 优惠券 ----------
export function couponApplicableAmount(cart, coupon, dishes) {
  const items = Array.isArray(cart) ? cart : [];
  const scope = coupon && coupon.scopeCategoryId;
  if (!scope) {
    return items.reduce(function (s, it) {
      return s + it.unitPrice * it.qty;
    }, 0);
  }
  let total = 0;
  items.forEach(function (it) {
    const dish = (dishes || []).find(function (d) {
      return d.id === it.dishId;
    });
    if (dish && dish.categoryId === scope) total += it.unitPrice * it.qty;
  });
  return total;
}

// 券是否可用于当前商品：返回 { usable, reason }（不可用原因用于置灰与说明）
export function couponEligibility(coupon, cart, dishes) {
  if (!coupon) return { usable: false, reason: '优惠券不存在' };
  if (coupon.state === 'used') return { usable: false, reason: '已使用' };
  if (coupon.state === 'expired') return { usable: false, reason: '已过期' };
  const applicable = couponApplicableAmount(cart, coupon, dishes);
  if (coupon.scopeCategoryId && applicable === 0) {
    return { usable: false, reason: '仅限「' + coupon.scope + '」商品使用' };
  }
  if (applicable < (coupon.threshold || 0)) {
    return { usable: false, reason: '还差 ¥' + formatMoney((coupon.threshold || 0) - applicable) + ' 可用' };
  }
  return { usable: true, reason: '' };
}

export function calcCouponDiscount(coupon, goodsAmount, applicableAmount) {
  if (!coupon) return 0;
  const base = applicableAmount == null ? goodsAmount : applicableAmount;
  if (base < (coupon.threshold || 0)) return 0;
  return Math.min(coupon.amount || 0, base);
}

export function calcOrderAmounts(cart, deliveryType, coupon, dishes) {
  const items = Array.isArray(cart) ? cart : [];
  const count = items.reduce(function (s, it) {
    return s + (it.qty || 0);
  }, 0);
  const goodsAmount = items.reduce(function (s, it) {
    return s + it.unitPrice * it.qty;
  }, 0);
  const packingFee = count * RULES.packingFeePerItem;
  const applicable = coupon ? couponApplicableAmount(items, coupon, dishes) : goodsAmount;
  const couponDiscount = calcCouponDiscount(coupon, goodsAmount, applicable);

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
    couponApplicableAmount: applicable,
    couponDiscount: couponDiscount,
    totalAmount: totalAmount,
    isDelivery: isDelivery,
    freeDelivery: isDelivery && count > 0 && deliveryFee === 0,
    minOrderShortfall: minOrderShortfall,
    canCheckout: count > 0 && minOrderShortfall === 0,
  };
}

// 当前商品金额下可用的优惠券（可用且达到门槛），按优惠金额从高到低
export function eligibleCoupons(coupons, cart, dishes) {
  return (coupons || [])
    .filter(function (c) {
      return couponEligibility(c, cart, dishes).usable;
    })
    .sort(function (a, b) {
      return (b.amount || 0) - (a.amount || 0);
    });
}

export function pickBestCoupon(coupons, cart, dishes) {
  const list = eligibleCoupons(coupons, cart, dishes);
  return list.length ? list[0] : null;
}

// ---------- 持久化 ----------
export function loadCart() {
  try {
    const raw = localStorage.getItem(CART_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list.map(function (i) {
      return Object.assign({}, i, { checked: i.checked !== false });
    });
  } catch (e) {
    return [];
  }
}

export function saveCart(cart) {
  try {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
  } catch (e) {
    // 存储失败不阻断主流程（例如隐私模式下保持内存态）
  }
  return cart;
}

export function addToCart(dish, selections, qty) {
  const item = createCartItem(dish, selections, qty);
  return saveCart(addItem(loadCart(), item));
}

export function updateCartQty(key, delta) {
  return saveCart(updateQty(loadCart(), key, delta));
}

export function setCartQty(key, qty) {
  return saveCart(setQty(loadCart(), key, qty));
}

export function removeCartItem(key) {
  return saveCart(removeItem(loadCart(), key));
}

export function removeCheckedItems() {
  const cart = loadCart();
  return saveCart(
    cart.filter(function (i) {
      return i.checked === false;
    })
  );
}

export function toggleChecked(key, checked) {
  return saveCart(setChecked(loadCart(), key, checked));
}

export function toggleAllChecked(checked, validKeys) {
  return saveCart(setAllChecked(loadCart(), checked, validKeys));
}

export function clearCart() {
  return saveCart([]);
}