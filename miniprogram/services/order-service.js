// 订单服务（本地存储版，与 server/app/services/order_service.py 规则保持一致）
// 状态机：待付款 → 待接单 → 制作中 → 待取餐 / 配送中 → 已完成；另有已取消 / 超时关闭
const storage = require('./storage');
const rules = require('../config/rules');
const {
  RULES,
  STORES,
  ORDER_STATUS,
  STATUS_TEXT,
  REFUND_STATUS_TEXT,
  DELIVERY_TYPE,
  TRANSITIONS,
  FILTER_STATUS,
  statusText
} = rules;
const { calcOrderAmounts } = require('../utils/pricing');
const payment = require('./payment');
const addressService = require('./address-service');
const menuService = require('./menu-service');
const couponService = require('./coupon-service');
const api = require('./api');

const ORDERS_KEY = 'shousi:orders:v1';
const PHONE_RE = /^1[3-9]\d{9}$/;

function nowMs(now) {
  if (now === undefined || now === null) return Date.now();
  if (now instanceof Date) return now.getTime();
  return Number(now);
}

function canTransition(from, to) {
  return (TRANSITIONS[from] || []).indexOf(to) >= 0;
}

function loadOrdersRaw() {
  const list = storage.get(ORDERS_KEY, []);
  return Array.isArray(list) ? list : [];
}

function saveOrders(list) {
  storage.set(ORDERS_KEY, list);
}

function pad(n) {
  return n < 10 ? '0' + n : String(n);
}

function genOrderNo(ts, existing) {
  const d = new Date(ts);
  const base =
    'SS' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds());
  for (let i = 0; i < 20; i++) {
    const no = base + String(Math.floor(Math.random() * 10000)).padStart(4, '0');
    if (!existing.some(function (o) { return o.orderNo === no; })) return no;
  }
  return base + String(Date.now() % 10000).padStart(4, '0');
}

function genPickupCode(orders) {
  const used = {};
  orders.forEach(function (o) {
    if (o.pickupCode && [ORDER_STATUS.COMPLETED, ORDER_STATUS.CANCELLED, ORDER_STATUS.CLOSED].indexOf(o.status) < 0) {
      used[o.pickupCode] = true;
    }
  });
  for (let i = 0; i < 30; i++) {
    const code = String(1000 + Math.floor(Math.random() * 9000));
    if (!used[code]) return code;
  }
  return String(1000 + Math.floor(Math.random() * 9000));
}

function present(order) {
  if (!order) return null;
  const out = Object.assign({}, order);
  out.statusText = statusText(order);
  out.refundStatus = order.refundStatus || 'none';
  out.refundStatusText = REFUND_STATUS_TEXT[out.refundStatus] || '';
  // 服务端订单条目可能没有 icon（图片路径在异端机器不可用时回退表情占位）
  out.items = (order.items || []).map(function (it) {
    return Object.assign({}, it, { icon: it.icon || '🍣' });
  });
  return out;
}

// 将服务端订单合并进本地存储（服务端为权威，本地仅作展示缓存与兜底计算）
function mergeServerOrder(serverOrder) {
  if (!serverOrder || !serverOrder.orderNo) return null;
  const raw = Object.assign({}, serverOrder);
  delete raw.statusText;
  delete raw.refundStatusText;
  const list = loadOrdersRaw();
  const idx = list.findIndex(function (o) {
    return o.orderNo === raw.orderNo;
  });
  if (idx >= 0) list[idx] = raw;
  else list.unshift(raw);
  saveOrders(list);
  return present(raw);
}

function isApiUnavailable(err) {
  return !!err && err.code === 'API_UNAVAILABLE';
}

// 远程优先/本地兜底的统一收口：业务错误原样抛出；仅网络不可用且非严格模式时兜底
async function remoteOrLocal(remoteFn, localFn) {
  if (!api.isEnabled()) return localFn();
  try {
    return await remoteFn();
  } catch (err) {
    if (isApiUnavailable(err) && rules.API_CONFIG.mode !== 'api') return localFn();
    throw err;
  }
}

// 待支付订单超过支付时限则关闭（退回优惠券；库存按未关闭订单实时计算，自动回补）
function expireIfNeeded(order, ts) {
  if (order.status === ORDER_STATUS.PENDING_PAY && ts >= order.payDeadline) {
    return Object.assign({}, order, { status: ORDER_STATUS.CLOSED, closedAt: ts, updatedAt: ts });
  }
  return order;
}

// 读取前统一清理超时未支付订单，返回按创建时间倒序的列表
function refreshExpired(now) {
  const ts = nowMs(now);
  const list = loadOrdersRaw();
  let changed = false;
  const next = list.map(function (o) {
    const n = expireIfNeeded(o, ts);
    if (n !== o) {
      changed = true;
      couponService.releaseForOrder(o.orderNo);
    }
    return n;
  });
  if (changed) saveOrders(next);
  return next.slice().sort(function (a, b) {
    return b.createdAt - a.createdAt;
  });
}

function matchFilter(order, filterId) {
  const statuses = FILTER_STATUS[filterId || 'all'];
  if (!statuses) return true;
  return statuses.indexOf(order.status) >= 0;
}

function listOrders(now, filterId) {
  return refreshExpired(now)
    .filter(function (o) {
      return matchFilter(o, filterId || 'all');
    })
    .map(present);
}

function getOrder(orderNo, now) {
  const found = refreshExpired(now).find(function (o) {
    return o.orderNo === orderNo;
  });
  return present(found || null);
}

function resolveStore(storeId) {
  if (!storeId) return STORES[0];
  const store = STORES.find(function (s) {
    return s.id === storeId;
  });
  if (!store) throw new Error('门店不存在');
  return store;
}

function normalizeContact(contact) {
  const c = contact && typeof contact === 'object' ? contact : {};
  const name = String(c.name == null ? '' : c.name).trim().slice(0, 20) || '食客';
  const phone = String(c.phone || '').trim();
  if (phone && !PHONE_RE.test(phone)) throw new Error('请填写正确的 11 位联系手机号');
  return { name: name, phone: phone };
}

// 库存校验：同一菜品多规格合并累计，不得超过剩余库存
function validateStock(cart) {
  const totalByDish = {};
  cart.forEach(function (it) {
    totalByDish[it.dishId] = (totalByDish[it.dishId] || 0) + (it.qty || 0);
  });
  Object.keys(totalByDish).forEach(function (dishId) {
    const dish = menuService.getDish(dishId);
    if (!dish) throw new Error('菜品不存在');
    if (dish.onSale === false) throw new Error('商品「' + dish.name + '」已下架');
    const remain = dish.stockRemaining == null ? 0 : dish.stockRemaining;
    const total = totalByDish[dishId];
    if (remain <= 0) throw new Error('商品「' + dish.name + '」已售罄');
    if (total > remain) throw new Error('「' + dish.name + '」库存不足，仅剩 ' + remain + ' 份');
  });
}

// 创建订单：校验库存/门店/取餐信息/优惠券，重新计算金额，返回待支付订单
function createOrder(params) {
  const p = params || {};
  const ts = nowMs(p.now);
  const cart = Array.isArray(p.cart) ? p.cart : [];
  if (!cart.length) throw new Error('购物车为空，请先选择菜品');

  const deliveryType = p.deliveryType === DELIVERY_TYPE.PICKUP ? DELIVERY_TYPE.PICKUP : DELIVERY_TYPE.DELIVERY;
  const store = resolveStore(p.storeId);
  if (deliveryType === DELIVERY_TYPE.DELIVERY && !store.supportsDelivery) {
    throw new Error('当前门店不支持配送，请切换门店或选择到店自取');
  }

  let address = null;
  let contact = null;
  let pickupTime = null;
  let deliveryTime = null;
  if (deliveryType === DELIVERY_TYPE.DELIVERY) {
    address = addressService.normalizeAddress(p.address);
    deliveryTime = String(p.deliveryTime || '尽快送达').trim().slice(0, 30) || '尽快送达';
  } else {
    contact = normalizeContact(p.contact);
    pickupTime = String(p.pickupTime || '').trim().slice(0, 30);
    if (!pickupTime) throw new Error('请选择取餐时间');
  }

  validateStock(cart);

  const baseAmounts = calcOrderAmounts(cart, deliveryType);
  if (!baseAmounts.canCheckout) {
    if (baseAmounts.minOrderShortfall > 0) {
      throw new Error(
        '外卖配送满 ' + RULES.minOrderAmount / 100 + ' 元起送，还差 ' + baseAmounts.minOrderShortfall / 100 + ' 元'
      );
    }
    throw new Error('购物车为空，请先选择菜品');
  }

  let coupon = null;
  if (p.couponId) {
    coupon = couponService.validateForUse(p.couponId, cart, baseAmounts.goodsAmount);
  }
  const amounts = calcOrderAmounts(cart, deliveryType, coupon);

  const remark = String(p.remark == null ? '' : p.remark).trim().slice(0, 100);
  const estimateMinutes =
    deliveryType === DELIVERY_TYPE.PICKUP ? store.pickupEstimateMinutes : store.deliveryEstimateMinutes;
  const list = loadOrdersRaw();

  const order = {
    orderNo: genOrderNo(ts, list),
    status: ORDER_STATUS.PENDING_PAY,
    deliveryType: deliveryType,
    storeId: store.id,
    storeName: store.fullName,
    items: cart.map(function (it) {
      return {
        key: it.key || it.dishId + '|' + (it.specText || ''),
        dishId: it.dishId,
        name: it.name,
        image: it.image || '',
        icon: it.icon || '🍣',
        specText: it.specText || '默认规格',
        selections: it.selections || [],
        unitPrice: it.unitPrice,
        qty: it.qty,
        subtotal: it.unitPrice * it.qty
      };
    }),
    count: amounts.count,
    goodsAmount: amounts.goodsAmount,
    packingFee: amounts.packingFee,
    deliveryFee: amounts.deliveryFee,
    couponId: coupon ? coupon.id : null,
    couponTitle: coupon ? coupon.title : null,
    couponDiscount: amounts.couponDiscount,
    totalAmount: amounts.totalAmount,
    address: address,
    contact: contact,
    pickupStore:
      deliveryType === DELIVERY_TYPE.PICKUP
        ? { id: store.id, name: store.fullName, address: store.address, phone: store.phone, businessHours: store.businessHours }
        : null,
    pickupCode: null,
    pickupTime: pickupTime,
    deliveryTime: deliveryTime,
    remark: remark,
    createdAt: ts,
    estimatedAt: ts + estimateMinutes * 60 * 1000,
    payDeadline: ts + RULES.payTimeoutMinutes * 60 * 1000,
    paidAt: null,
    acceptedAt: null,
    pickupReadyAt: null,
    deliveringAt: null,
    completedAt: null,
    cancelledAt: null,
    closedAt: null,
    refundedAt: null,
    payChannel: null,
    transactionId: null,
    cancelReason: null,
    cancelledBy: null,
    refundStatus: 'none',
    reviewed: false,
    review: null,
    afterSale: null,
    updatedAt: ts
  };

  list.unshift(order);
  saveOrders(list);
  if (coupon) couponService.markUsed(coupon.id, order.orderNo, ts);
  return present(order);
}

// 支付订单：幂等；支付成功进入「待接单」，自取订单生成取餐码；simulateFail 用于演示支付失败
// 后端启用时优先服务端支付（未配置/网络不可用兜底本地模拟支付）
async function payOrder(orderNo, options) {
  const opts = options || {};
  if (api.isEnabled()) {
    try {
      const body = await api.post('/api/orders/' + encodeURIComponent(orderNo) + '/pay', {
        channel: opts.channel,
        simulateFail: !!opts.simulateFail
      });
      const merged = mergeServerOrder(body);
      if (merged && merged.status !== ORDER_STATUS.PENDING_PAY) return merged;
      throw new Error('支付失败，请重试');
    } catch (err) {
      // 仅网络不可用时兜底本地模拟支付；业务错误（含模拟失败）原样抛出
      if (!isApiUnavailable(err) || rules.API_CONFIG.mode === 'api') throw err;
    }
  }
  const ts = nowMs(opts.now);
  const list = refreshExpired(ts);
  const idx = list.findIndex(function (o) {
    return o.orderNo === orderNo;
  });
  if (idx < 0) throw new Error('订单不存在');
  const order = list[idx];

  if (
    [
      ORDER_STATUS.PENDING_ACCEPT,
      ORDER_STATUS.MAKING,
      ORDER_STATUS.WAITING_PICKUP,
      ORDER_STATUS.DELIVERING,
      ORDER_STATUS.COMPLETED,
      'PAID'
    ].indexOf(order.status) >= 0
  ) {
    return present(order); // 幂等：不重复扣款
  }
  if (order.status === ORDER_STATUS.CANCELLED) throw new Error('订单已取消，无法支付');
  if (order.status === ORDER_STATUS.CLOSED) throw new Error('订单已取消，请重新下单');
  if (order.status !== ORDER_STATUS.PENDING_PAY) throw new Error('当前订单状态不可支付');

  const result = await payment.pay(order, { channel: opts.channel, simulateFail: !!opts.simulateFail });
  if (!result || !result.success) {
    throw new Error((result && result.message) || '支付失败，请重试');
  }

  // 支付期间订单可能已被取消/超时关闭，重新读取最新状态
  const latestList = refreshExpired(opts.now === undefined && opts.payTime === undefined ? Date.now() : ts);
  const latestIdx = latestList.findIndex(function (o) {
    return o.orderNo === orderNo;
  });
  if (latestIdx < 0) throw new Error('订单不存在');
  const latest = latestList[latestIdx];
  if (latest.status !== ORDER_STATUS.PENDING_PAY) {
    throw new Error('支付期间订单状态已变更（' + (STATUS_TEXT[latest.status] || latest.status) + '），未完成支付');
  }

  const payTs = opts.payTime !== undefined ? nowMs(opts.payTime) : opts.now !== undefined ? ts : Date.now();
  const paid = Object.assign({}, latest, {
    status: ORDER_STATUS.PENDING_ACCEPT,
    paidAt: payTs,
    payChannel: result.channel || 'wechat',
    transactionId: result.transactionId || '',
    updatedAt: payTs
  });
  if (paid.deliveryType === DELIVERY_TYPE.PICKUP && !paid.pickupCode) {
    paid.pickupCode = genPickupCode(latestList);
  }
  latestList[latestIdx] = paid;
  saveOrders(latestList);
  return present(paid);
}

// 取消订单：待付款 / 待接单 / 制作中 / 待取餐可取消；重复取消幂等；已支付订单模拟原路退款并退回优惠券
function cancelOrder(orderNo, now, reason) {
  const ts = nowMs(now);
  const list = refreshExpired(ts);
  const idx = list.findIndex(function (o) {
    return o.orderNo === orderNo;
  });
  if (idx < 0) throw new Error('订单不存在');
  const order = list[idx];
  if (order.status === ORDER_STATUS.CANCELLED) return present(order);
  if (order.status === ORDER_STATUS.CLOSED) throw new Error('订单已取消');
  if (order.status === ORDER_STATUS.COMPLETED) throw new Error('订单已完成，无法取消');
  const cancellable = [
    ORDER_STATUS.PENDING_PAY,
    ORDER_STATUS.PENDING_ACCEPT,
    ORDER_STATUS.MAKING,
    ORDER_STATUS.WAITING_PICKUP,
    'PAID'
  ];
  if (cancellable.indexOf(order.status) < 0) {
    throw new Error('当前订单状态无法取消，请联系商家');
  }

  const wasPaid = order.status !== ORDER_STATUS.PENDING_PAY || !!order.paidAt;
  const next = Object.assign({}, order, {
    status: ORDER_STATUS.CANCELLED,
    cancelledAt: ts,
    cancelledBy: 'user',
    cancelReason: String(reason || '').trim().slice(0, 50) || '用户取消',
    updatedAt: ts
  });
  if (wasPaid) {
    next.refundStatus = 'refunded';
    next.refundedAt = ts;
  }
  list[idx] = next;
  saveOrders(list);
  couponService.releaseForOrder(orderNo);
  return present(next);
}

// 商家拒单：仅待接单可拒单；必须填写拒单原因；模拟退款并退回优惠券
function rejectOrder(orderNo, reason, now) {
  const ts = nowMs(now);
  const text = String(reason || '').trim().slice(0, 50);
  if (!text) throw new Error('请填写拒单原因');
  const list = refreshExpired(ts);
  const idx = list.findIndex(function (o) {
    return o.orderNo === orderNo;
  });
  if (idx < 0) throw new Error('订单不存在');
  const order = list[idx];
  if (order.status === ORDER_STATUS.CANCELLED) return present(order);
  if (order.status !== ORDER_STATUS.PENDING_ACCEPT) throw new Error('仅待接单订单可以拒单');
  const next = Object.assign({}, order, {
    status: ORDER_STATUS.CANCELLED,
    cancelledAt: ts,
    cancelledBy: 'merchant',
    cancelReason: text,
    refundStatus: 'refunded',
    refundedAt: ts,
    updatedAt: ts
  });
  list[idx] = next;
  saveOrders(list);
  couponService.releaseForOrder(orderNo);
  return present(next);
}

// 通用状态流转（商家接单、出餐、骑手取餐、确认收货等；小程序端用于演示按钮）
function transitionOrder(orderNo, toStatus, now, reason) {
  const ts = nowMs(now);
  const list = refreshExpired(ts);
  const idx = list.findIndex(function (o) {
    return o.orderNo === orderNo;
  });
  if (idx < 0) throw new Error('订单不存在');
  const order = list[idx];
  if (order.status === toStatus) return present(order);
  if (!Object.prototype.hasOwnProperty.call(TRANSITIONS, toStatus)) {
    throw new Error('未知的订单状态：' + toStatus);
  }
  if (toStatus === ORDER_STATUS.DELIVERING && order.deliveryType !== DELIVERY_TYPE.DELIVERY) {
    throw new Error('自提订单无需配送');
  }
  if (toStatus === ORDER_STATUS.WAITING_PICKUP && order.deliveryType !== DELIVERY_TYPE.PICKUP) {
    throw new Error('外卖订单请选择配送中');
  }
  if (!canTransition(order.status, toStatus)) {
    throw new Error(
      '订单状态不可由「' + statusText(order) + '」变更为「' + (STATUS_TEXT[toStatus] || toStatus) + '」'
    );
  }
  const next = Object.assign({}, order, { status: toStatus, updatedAt: ts });
  if (toStatus === ORDER_STATUS.MAKING) next.acceptedAt = ts;
  else if (toStatus === ORDER_STATUS.WAITING_PICKUP) next.pickupReadyAt = ts;
  else if (toStatus === ORDER_STATUS.DELIVERING) next.deliveringAt = ts;
  else if (toStatus === ORDER_STATUS.COMPLETED) next.completedAt = ts;
  else if (toStatus === ORDER_STATUS.CANCELLED) {
    next.cancelledAt = ts;
    next.cancelledBy = 'merchant';
    next.cancelReason = String(reason || '').trim().slice(0, 50) || '商家拒单';
    if (order.status === ORDER_STATUS.PENDING_ACCEPT) {
      next.refundStatus = 'refunded';
      next.refundedAt = ts;
    }
  } else if (toStatus === ORDER_STATUS.CLOSED) next.closedAt = ts;

  list[idx] = next;
  saveOrders(list);
  if (toStatus === ORDER_STATUS.CANCELLED || toStatus === ORDER_STATUS.CLOSED) {
    couponService.releaseForOrder(orderNo);
  }
  return present(next);
}

function score(value, name, required, fallback) {
  if (value === undefined || value === null || value === '') {
    if (required) throw new Error('请选择' + name);
    return fallback;
  }
  const n = Number(value);
  if (!(n >= 1 && n <= 5)) throw new Error(name + '需为 1-5 星');
  return Math.floor(n);
}

// 订单评价：仅已完成且未评价订单可提交；图片最多 3 张
function reviewOrder(orderNo, params, now) {
  const p = params || {};
  const ts = nowMs(now);
  const rating = score(p.rating, '总体评分', true);
  const taste = score(p.taste, '口味评分', false, rating);
  const packaging = score(p.packaging, '包装评分', false, rating);
  const service = score(p.service, '服务评分', false, rating);
  const content = String(p.content || '').trim().slice(0, 300);
  const images = Array.isArray(p.images)
    ? p.images
        .filter(function (i) {
          return typeof i === 'string' && i.trim();
        })
        .slice(0, 3)
    : [];

  const list = loadOrdersRaw();
  const idx = list.findIndex(function (o) {
    return o.orderNo === orderNo;
  });
  if (idx < 0) throw new Error('订单不存在');
  const order = list[idx];
  if (order.status !== ORDER_STATUS.COMPLETED) throw new Error('订单完成后才能评价');
  if (order.reviewed) throw new Error('该订单已评价');
  const review = {
    rating: rating,
    taste: taste,
    packaging: packaging,
    service: service,
    content: content,
    images: images,
    anonymous: !!p.anonymous,
    createdAt: ts
  };
  const next = Object.assign({}, order, { reviewed: true, review: review, updatedAt: ts });
  list[idx] = next;
  saveOrders(list);
  return present(next);
}

// 申请售后：仅已完成订单可申请；审核中禁止重复申请
function applyAfterSale(orderNo, params, now) {
  const p = params || {};
  const ts = nowMs(now);
  const saleType = String(p.type || '仅退款').trim().slice(0, 20);
  const reason = String(p.reason || '').trim().slice(0, 200);
  if (!reason) throw new Error('请填写售后原因');
  const list = loadOrdersRaw();
  const idx = list.findIndex(function (o) {
    return o.orderNo === orderNo;
  });
  if (idx < 0) throw new Error('订单不存在');
  const order = list[idx];
  if (order.status !== ORDER_STATUS.COMPLETED) {
    throw new Error('订单完成后才能申请售后');
  }
  if (order.afterSale) {
    if (order.afterSale.status === 'pending') throw new Error('售后审核中，请勿重复申请');
    throw new Error('该订单已申请过售后');
  }
  const afterSale = {
    id: 'as' + ts,
    type: saleType,
    reason: reason,
    status: 'pending',
    progressText: '商家审核中',
    appliedAt: ts
  };
  const next = Object.assign({}, order, { afterSale: afterSale, updatedAt: ts });
  list[idx] = next;
  saveOrders(list);
  return present(next);
}

// ---------- 远程优先的异步变体（后端启用时走 /api/**，否则兜底上面的本地实现） ----------

// 提交订单：服务端重新计价/扣库存并返回订单，本地合并缓存
async function submitOrder(params) {
  const p = params || {};
  return remoteOrLocal(
    async function () {
      const body = await api.post('/api/orders', {
        cart: p.cart,
        deliveryType: p.deliveryType,
        storeId: p.storeId,
        address: p.address,
        contact: p.contact,
        pickupTime: p.pickupTime,
        deliveryTime: p.deliveryTime,
        remark: p.remark,
        couponId: p.couponId
      });
      return mergeServerOrder(body);
    },
    function () {
      return createOrder(p);
    }
  );
}

async function cancelOrderRemote(orderNo, now, reason) {
  return remoteOrLocal(
    async function () {
      const body = await api.post('/api/orders/' + encodeURIComponent(orderNo) + '/cancel', { reason: reason });
      return mergeServerOrder(body);
    },
    function () {
      return cancelOrder(orderNo, now, reason);
    }
  );
}

async function rejectOrderRemote(orderNo, reason, now) {
  return remoteOrLocal(
    async function () {
      const body = await api.post('/api/orders/' + encodeURIComponent(orderNo) + '/reject', { reason: reason });
      return mergeServerOrder(body);
    },
    function () {
      return rejectOrder(orderNo, reason, now);
    }
  );
}

async function transitionOrderRemote(orderNo, toStatus, now, reason) {
  return remoteOrLocal(
    async function () {
      const body = await api.post('/api/orders/' + encodeURIComponent(orderNo) + '/transition', {
        toStatus: toStatus,
        reason: reason
      });
      return mergeServerOrder(body);
    },
    function () {
      return transitionOrder(orderNo, toStatus, now, reason);
    }
  );
}

async function reviewOrderRemote(orderNo, params, now) {
  return remoteOrLocal(
    async function () {
      const body = await api.post('/api/orders/' + encodeURIComponent(orderNo) + '/review', params || {});
      return mergeServerOrder(body);
    },
    function () {
      return reviewOrder(orderNo, params, now);
    }
  );
}

async function applyAfterSaleRemote(orderNo, params, now) {
  return remoteOrLocal(
    async function () {
      const body = await api.post('/api/orders/' + encodeURIComponent(orderNo) + '/after-sale', params || {});
      return mergeServerOrder(body);
    },
    function () {
      return applyAfterSale(orderNo, params, now);
    }
  );
}

// 拉取订单列表并合并进本地缓存，再按本地口径（present/超时清理）返回当前筛选结果
async function listOrdersRemote(now, filterId) {
  const filter = filterId || 'all';
  if (!api.isEnabled()) return listOrders(now, filter);
  try {
    const body = await api.get('/api/orders?status=' + encodeURIComponent(filter));
    const orders = (body && body.orders) || [];
    orders.forEach(function (o) {
      mergeServerOrder(o);
    });
    return listOrders(now, filter);
  } catch (err) {
    if (isApiUnavailable(err) && rules.API_CONFIG.mode !== 'api') return listOrders(now, filter);
    throw err;
  }
}

// 拉取单笔订单；服务端 404 时若本地有缓存仍返回本地（离线下单的订单），否则抛出
async function getOrderRemote(orderNo, now) {
  if (!api.isEnabled()) return getOrder(orderNo, now);
  try {
    const body = await api.get('/api/orders/' + encodeURIComponent(orderNo));
    mergeServerOrder(body);
    return getOrder(orderNo, now);
  } catch (err) {
    if (isApiUnavailable(err) && rules.API_CONFIG.mode !== 'api') return getOrder(orderNo, now);
    const local = getOrder(orderNo, now);
    if (local) return local;
    throw err;
  }
}

// 订单列表分页：对已缓存/已拉取的订单做客户端切片（服务端列表接口一次返回筛选全量）
function listOrdersPage(now, filterId, page, pageSize) {
  const all = listOrders(now, filterId || 'all');
  const total = all.length;
  const size = pageSize > 0 ? Math.floor(pageSize) : 10;
  const p = page > 0 ? Math.floor(page) : 1;
  return {
    list: all.slice((p - 1) * size, p * size),
    total: total,
    page: p,
    pageSize: size,
    hasMore: p * size < total
  };
}

module.exports = {
  ORDER_STATUS,
  STATUS_TEXT,
  DELIVERY_TYPE,
  TRANSITIONS,
  ORDER_FILTERS: rules.ORDER_FILTERS,
  canTransition,
  listOrders,
  getOrder,
  createOrder,
  payOrder,
  cancelOrder,
  rejectOrder,
  transitionOrder,
  reviewOrder,
  applyAfterSale,
  submitOrder,
  cancelOrderRemote,
  rejectOrderRemote,
  transitionOrderRemote,
  reviewOrderRemote,
  applyAfterSaleRemote,
  listOrdersRemote,
  getOrderRemote,
  listOrdersPage
};