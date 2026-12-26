// 优惠券服务：列表（可使用 / 已使用 / 已过期）、可用性校验、核销与退回；
// 启用后端时券池以 /api/coupons 缓存为准，本地核销记录优先合并状态
const storage = require('./storage');
const api = require('./api');
const { COUPONS } = require('../data/menu');
const { couponEligibility } = require('../utils/pricing');
const { formatMoney } = require('../utils/format');

const USED_KEY = 'shousi:coupons:v1';
const COUPON_CACHE_KEY = 'shousi:couponCache:v1';

function usedMap() {
  const m = storage.get(USED_KEY, {});
  return m && typeof m === 'object' ? m : {};
}

function decorate(coupon, used) {
  const item = Object.assign({}, coupon);
  let state = 'available';
  if (coupon.status === 'expired' || coupon.state === 'expired') state = 'expired';
  else if (coupon.state === 'used') state = 'used';
  if (used[coupon.id] && used[coupon.id].used) {
    state = 'used';
    item.usedAt = used[coupon.id].usedAt;
    item.orderNo = used[coupon.id].orderNo;
  }
  item.state = state;
  item.thresholdText = coupon.thresholdText || '满 ' + coupon.threshold / 100 + ' 元可用';
  return item;
}

// 后端券池缓存（refreshCoupons 成功时写入）；无缓存时用内置 COUPONS
function baseCoupons() {
  const cached = storage.get(COUPON_CACHE_KEY, null);
  return Array.isArray(cached) && cached.length ? cached : COUPONS;
}

// 从后端刷新券池到本地缓存；未启用 API 或失败时保持现有券池，返回是否刷新成功
function refreshCoupons() {
  if (!api.isEnabled()) return Promise.resolve(false);
  return api
    .get('/api/coupons')
    .then(function (body) {
      if (!body || !Array.isArray(body.coupons) || !body.coupons.length) return false;
      storage.set(COUPON_CACHE_KEY, body.coupons);
      return true;
    })
    .catch(function () {
      return false;
    });
}

function listCoupons(status) {
  const used = usedMap();
  const items = baseCoupons().map(function (c) {
    return decorate(c, used);
  });
  if (status === 'available' || status === 'used' || status === 'expired') {
    return items.filter(function (c) {
      return c.state === status;
    });
  }
  return items;
}

function summary() {
  const counts = { available: 0, used: 0, expired: 0 };
  listCoupons().forEach(function (c) {
    counts[c.state] = (counts[c.state] || 0) + 1;
  });
  return counts;
}

function getCoupon(couponId) {
  return (
    listCoupons().find(function (c) {
      return c.id === couponId;
    }) || null
  );
}

// 校验优惠券能否用于当前商品，返回券信息，否则抛出原因
function validateForUse(couponId, cart, goodsAmount) {
  const coupon = getCoupon(couponId);
  if (!coupon) throw new Error('优惠券不存在');
  if (coupon.state === 'expired') throw new Error('优惠券已过期');
  if (coupon.state === 'used') throw new Error('优惠券已使用');
  const items = Array.isArray(cart) ? cart : [];
  const el = couponEligibility(coupon, items);
  if (!el.usable) {
    // 与后端文案保持一致：适用范围不符 / 未达门槛
    if (coupon.scopeCategoryId) {
      const applicable = items.reduce(function (s, it) {
        const d = require('./menu-service').getDish(it.dishId);
        return d && d.categoryId === coupon.scopeCategoryId ? s + it.unitPrice * it.qty : s;
      }, 0);
      if (applicable === 0) throw new Error('该优惠券仅限「' + coupon.scope + '」商品使用');
    }
    throw new Error('未达到优惠券使用门槛（满 ' + coupon.threshold / 100 + ' 元可用）');
  }
  return coupon;
}

// 结算/购物车优惠券弹层选项：按当前商品计算可用性与不可用原因（页面共享）
function listCouponOptions(calcItems, selectedId) {
  const items = Array.isArray(calcItems) ? calcItems : [];
  return listCoupons().map(function (c) {
    const el = couponEligibility(c, items);
    let reason = el.reason;
    if (c.state === 'used') reason = '已使用';
    if (c.state === 'expired') reason = '已过期';
    return {
      id: c.id,
      title: c.title,
      scope: c.scope,
      thresholdText: c.thresholdText,
      validUntil: c.validUntil,
      amountText: '¥' + formatMoney(c.amount),
      usable: el.usable,
      reason: reason,
      selected: selectedId === c.id
    };
  });
}

function markUsed(couponId, orderNo, ts) {
  const used = usedMap();
  used[couponId] = { used: true, orderNo: orderNo, usedAt: ts };
  storage.set(USED_KEY, used);
}

function releaseForOrder(orderNo) {
  const used = usedMap();
  let changed = false;
  Object.keys(used).forEach(function (id) {
    if (used[id] && used[id].orderNo === orderNo) {
      delete used[id];
      changed = true;
    }
  });
  if (changed) storage.set(USED_KEY, used);
}

module.exports = {
  listCoupons,
  refreshCoupons,
  summary,
  getCoupon,
  validateForUse,
  listCouponOptions,
  markUsed,
  releaseForOrder
};