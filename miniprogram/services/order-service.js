// 订单服务：下单、支付、取消、超时关闭、状态流转
const storage = require('./storage');
const { RULES, STORE } = require('../config/rules');
const { calcOrderAmounts } = require('../utils/pricing');
const payment = require('./payment');
const addressService = require('./address-service');

const ORDERS_KEY = 'shousi:orders:v1';

const ORDER_STATUS = {
  PENDING_PAY: 'PENDING_PAY',
  PAID: 'PAID',
  DELIVERING: 'DELIVERING',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
  CLOSED: 'CLOSED'
};

const STATUS_TEXT = {
  PENDING_PAY: '待支付',
  PAID: '已支付 · 制作中',
  DELIVERING: '配送中',
  COMPLETED: '已完成',
  CANCELLED: '已取消',
  CLOSED: '超时关闭'
};

const DELIVERY_TYPE = { DELIVERY: 'delivery', PICKUP: 'pickup' };

// 订单状态机：仅允许以下流转
// PENDING_PAY -> PAID / CANCELLED / CLOSED
// PAID -> DELIVERING（仅配送单） / COMPLETED
// DELIVERING -> COMPLETED
const TRANSITIONS = {
  PENDING_PAY: ['PAID', 'CANCELLED', 'CLOSED'],
  PAID: ['DELIVERING', 'COMPLETED'],
  DELIVERING: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
  CLOSED: []
};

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
    'SS' +
    d.getFullYear() +
    pad(d.getMonth() + 1) +
    pad(d.getDate()) +
    pad(d.getHours()) +
    pad(d.getMinutes()) +
    pad(d.getSeconds());
  for (let i = 0; i < 20; i++) {
    const no = base + String(Math.floor(Math.random() * 10000)).padStart(4, '0');
    if (!existing.some(function (o) { return o.orderNo === no; })) return no;
  }
  return base + String(Date.now() % 10000).padStart(4, '0');
}

// 待支付订单超过支付时限则关闭
function expireIfNeeded(order, ts) {
  if (order.status === ORDER_STATUS.PENDING_PAY && ts >= order.payDeadline) {
    return Object.assign({}, order, {
      status: ORDER_STATUS.CLOSED,
      closedAt: ts,
      updatedAt: ts
    });
  }
  return order;
}

// 读取前统一清理超时未支付订单，返回最新列表（按创建时间倒序）
function refreshExpired(now) {
  const ts = nowMs(now);
  const list = loadOrdersRaw();
  let changed = false;
  const next = list.map(function (o) {
    const n = expireIfNeeded(o, ts);
    if (n !== o) changed = true;
    return n;
  });
  if (changed) saveOrders(next);
  return next.slice().sort(function (a, b) {
    return b.createdAt - a.createdAt;
  });
}

function listOrders(now) {
  return refreshExpired(now);
}

function getOrder(orderNo, now) {
  return (
    refreshExpired(now).find(function (o) {
      return o.orderNo === orderNo;
    }) || null
  );
}

// 创建订单：重新计算金额，不信任外部传入金额；返回待支付订单
function createOrder(params) {
  const p = params || {};
  const ts = nowMs(p.now);
  const cart = Array.isArray(p.cart) ? p.cart : [];
  if (!cart.length) throw new Error('购物车为空，请先选择菜品');

  const deliveryType =
    p.deliveryType === DELIVERY_TYPE.PICKUP ? DELIVERY_TYPE.PICKUP : DELIVERY_TYPE.DELIVERY;

  const amounts = calcOrderAmounts(cart, deliveryType);
  if (!amounts.canCheckout) {
    if (amounts.minOrderShortfall > 0) {
      throw new Error(
        '外卖配送满 ' +
          RULES.minOrderAmount / 100 +
          ' 元起送，还差 ' +
          amounts.minOrderShortfall / 100 +
          ' 元'
      );
    }
    throw new Error('购物车为空，请先选择菜品');
  }

  let address = null;
  if (deliveryType === DELIVERY_TYPE.DELIVERY) {
    address = addressService.normalizeAddress(p.address);
  }

  const remark = String(p.remark == null ? '' : p.remark).trim().slice(0, 100);
  const list = loadOrdersRaw();

  const order = {
    orderNo: genOrderNo(ts, list),
    status: ORDER_STATUS.PENDING_PAY,
    deliveryType: deliveryType,
    items: cart.map(function (it) {
      return {
        key: it.key || it.dishId + '|' + (it.specText || ''),
        dishId: it.dishId,
        name: it.name,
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
    totalAmount: amounts.totalAmount,
    address: address,
    pickupStore:
      deliveryType === DELIVERY_TYPE.PICKUP
        ? { name: STORE.name, address: STORE.address, phone: STORE.phone }
        : null,
    remark: remark,
    createdAt: ts,
    payDeadline: ts + RULES.payTimeoutMinutes * 60 * 1000,
    paidAt: null,
    payChannel: null,
    transactionId: null,
    cancelledAt: null,
    closedAt: null,
    completedAt: null,
    updatedAt: ts
  };

  list.unshift(order);
  saveOrders(list);
  return order;
}

// 支付订单：幂等（已支付直接返回）；取消/超时关闭的订单不可支付
async function payOrder(orderNo, options) {
  const opts = options || {};
  const ts = nowMs(opts.now);
  const list = refreshExpired(ts);
  const idx = list.findIndex(function (o) {
    return o.orderNo === orderNo;
  });
  if (idx < 0) throw new Error('订单不存在');
  const order = list[idx];

  if (
    order.status === ORDER_STATUS.PAID ||
    order.status === ORDER_STATUS.DELIVERING ||
    order.status === ORDER_STATUS.COMPLETED
  ) {
    return order; // 幂等：不重复扣款
  }
  if (order.status === ORDER_STATUS.CANCELLED) throw new Error('订单已取消，无法支付');
  if (order.status === ORDER_STATUS.CLOSED) throw new Error('订单已超时关闭，请重新下单');
  if (order.status !== ORDER_STATUS.PENDING_PAY) throw new Error('当前订单状态不可支付');

  const result = await payment.pay(order);
  if (!result || !result.success) {
    throw new Error((result && result.message) || '支付失败，请重试');
  }

  // 支付期间订单可能已被取消/超时关闭，重新读取最新状态
  const latestList = loadOrdersRaw();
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
    status: ORDER_STATUS.PAID,
    paidAt: payTs,
    payChannel: result.channel || 'mock',
    transactionId: result.transactionId || '',
    updatedAt: payTs
  });
  latestList[latestIdx] = paid;
  saveOrders(latestList);
  return paid;
}

// 取消订单：仅待支付可取消；重复取消幂等返回
function cancelOrder(orderNo, now) {
  const ts = nowMs(now);
  const list = refreshExpired(ts);
  const idx = list.findIndex(function (o) {
    return o.orderNo === orderNo;
  });
  if (idx < 0) throw new Error('订单不存在');
  const order = list[idx];
  if (order.status === ORDER_STATUS.CANCELLED) return order;
  if (order.status === ORDER_STATUS.CLOSED) throw new Error('订单已超时关闭');
  if (order.status !== ORDER_STATUS.PENDING_PAY) throw new Error('订单已支付，无法取消');

  const next = Object.assign({}, order, {
    status: ORDER_STATUS.CANCELLED,
    cancelledAt: ts,
    updatedAt: ts
  });
  list[idx] = next;
  saveOrders(list);
  return next;
}

// 通用状态流转（供商家端/骑手端或后端回调复用，小程序用户端不直接调用）
function transitionOrder(orderNo, toStatus, now) {
  const ts = nowMs(now);
  const list = refreshExpired(ts);
  const idx = list.findIndex(function (o) {
    return o.orderNo === orderNo;
  });
  if (idx < 0) throw new Error('订单不存在');
  const order = list[idx];
  if (order.status === toStatus) return order;
  if (!Object.prototype.hasOwnProperty.call(TRANSITIONS, toStatus)) {
    throw new Error('未知的订单状态：' + toStatus);
  }
  if (toStatus === ORDER_STATUS.DELIVERING && order.deliveryType !== DELIVERY_TYPE.DELIVERY) {
    throw new Error('自提订单无需配送');
  }
  if (!canTransition(order.status, toStatus)) {
    throw new Error(
      '订单状态不可由「' +
        (STATUS_TEXT[order.status] || order.status) +
        '」变更为「' +
        (STATUS_TEXT[toStatus] || toStatus) +
        '」'
    );
  }
  const next = Object.assign({}, order, { status: toStatus, updatedAt: ts });
  if (toStatus === ORDER_STATUS.COMPLETED) next.completedAt = ts;
  list[idx] = next;
  saveOrders(list);
  return next;
}

module.exports = {
  ORDER_STATUS,
  STATUS_TEXT,
  DELIVERY_TYPE,
  TRANSITIONS,
  canTransition,
  listOrders,
  getOrder,
  createOrder,
  payOrder,
  cancelOrder,
  transitionOrder
};