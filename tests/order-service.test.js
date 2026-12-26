const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { resetStorage } = require('./helpers/mock-wx');
const orderService = require('../miniprogram/services/order-service');
const cartService = require('../miniprogram/services/cart-service');
const addressService = require('../miniprogram/services/address-service');
const { getDishById } = require('../miniprogram/utils/pricing');
const { RULES } = require('../miniprogram/config/rules');

const { ORDER_STATUS } = orderService;

const ADDRESS = { name: '张三', phone: '13800138000', detail: '朝阳区望京街道 1 号院' };
const PICKUP_TIME = '尽快取餐（约 20 分钟）';

beforeEach(() => resetStorage());

function cartWith(dishId, selections, qty) {
  return [require('../miniprogram/utils/cart').createCartItem(getDishById(dishId), selections || [], qty || 1)];
}

test('createOrder：购物车为空抛错', () => {
  assert.throws(() => orderService.createOrder({ cart: [], deliveryType: 'delivery', address: ADDRESS }), /购物车为空/);
});

test('createOrder：外卖未达起送价抛错并提示差额', () => {
  const cart = cartWith('miso'); // 味噌汤 1200，还差 1800 起送
  assert.throws(
    () => orderService.createOrder({ cart: cart, deliveryType: 'delivery', address: ADDRESS }),
    /满 30 元起送，还差 18 元/
  );
});

test('createOrder：外卖缺少收货地址抛错', () => {
  const cart = cartWith('ebi'); // 3200
  assert.throws(() => orderService.createOrder({ cart: cart, deliveryType: 'delivery', address: null }), /请填写收货人姓名/);
  assert.throws(
    () => orderService.createOrder({ cart: cart, deliveryType: 'delivery', address: { name: '张三', phone: '138', detail: '详细地址五个字' } }),
    /11 位手机号/
  );
});

test('createOrder：外卖订单金额、地址、时限正确', () => {
  const cart = cartWith('ebi'); // 3200
  const now = 1700000000000;
  const order = orderService.createOrder({ cart: cart, deliveryType: 'delivery', address: ADDRESS, now: now });

  assert.match(order.orderNo, /^SS\d{18}$/);
  assert.equal(order.status, ORDER_STATUS.PENDING_PAY);
  assert.equal(order.deliveryType, 'delivery');
  assert.equal(order.goodsAmount, 3200);
  assert.equal(order.deliveryFee, 600);
  assert.equal(order.packingFee, 0);
  assert.equal(order.totalAmount, 3800);
  assert.equal(order.count, 1);
  assert.equal(order.address.name, '张三');
  assert.equal(order.pickupStore, null);
  assert.equal(order.createdAt, now);
  assert.equal(order.payDeadline, now + RULES.payTimeoutMinutes * 60 * 1000);
});

test('createOrder：到店自取不校验起送价，免配送费；未选取餐时间抛错', () => {
  const cart = cartWith('miso'); // 1200
  assert.throws(() => orderService.createOrder({ cart: cart, deliveryType: 'pickup' }), /请选择取餐时间/);

  const order = orderService.createOrder({ cart: cart, deliveryType: 'pickup', pickupTime: PICKUP_TIME });
  assert.equal(order.deliveryType, 'pickup');
  assert.equal(order.address, null);
  assert.equal(order.pickupStore.name, '鮨 · 松本（国贸店）');
  assert.equal(order.pickupTime, PICKUP_TIME);
  assert.equal(order.deliveryFee, 0);
  assert.equal(order.totalAmount, 1200);
  assert.equal(order.status, ORDER_STATUS.PENDING_PAY);
});

test('createOrder：满免配送门槛免配送费', () => {
  const cart = cartWith('sashimi-platter'); // 双人刺身拼盘默认 6800
  const order = orderService.createOrder({ cart: cart, deliveryType: 'delivery', address: ADDRESS });
  assert.equal(order.goodsAmount, 6800);
  assert.equal(order.deliveryFee, 0);
  assert.equal(order.totalAmount, 6800);
});

test('createOrder：不信任外部传入金额，备注裁剪到 100 字', () => {
  const cart = cartWith('ebi');
  const order = orderService.createOrder({
    cart: cart,
    deliveryType: 'delivery',
    address: ADDRESS,
    remark: '  ' + 'a'.repeat(120),
    totalAmount: 1,
    goodsAmount: 1
  });
  assert.equal(order.totalAmount, 3800);
  assert.equal(order.remark.length, 100);
});

test('payOrder：支付成功流转为待接单，重复支付幂等', async () => {
  const order = orderService.createOrder({ cart: cartWith('ebi'), deliveryType: 'delivery', address: ADDRESS });
  const paid = await orderService.payOrder(order.orderNo);
  assert.equal(paid.status, ORDER_STATUS.PENDING_ACCEPT);
  assert.equal(paid.payChannel, 'wechat');
  assert.match(paid.transactionId, /^MOCK\d+$/);
  assert.ok(paid.paidAt);

  const again = await orderService.payOrder(order.orderNo);
  assert.equal(again.status, ORDER_STATUS.PENDING_ACCEPT);
  assert.equal(again.transactionId, paid.transactionId);
});

test('payOrder：已取消或超时关闭的订单不可支付', async () => {
  const order = orderService.createOrder({ cart: cartWith('ebi'), deliveryType: 'delivery', address: ADDRESS });
  orderService.cancelOrder(order.orderNo);
  await assert.rejects(() => orderService.payOrder(order.orderNo), /订单已取消/);

  const now = 1700000000000;
  const timed = orderService.createOrder({ cart: cartWith('ebi'), deliveryType: 'delivery', address: ADDRESS, now: now });
  await assert.rejects(
    () => orderService.payOrder(timed.orderNo, { now: now + RULES.payTimeoutMinutes * 60 * 1000 + 1 }),
    /超时关闭/
  );
});

test('cancelOrder：仅待支付 / 待接单可取消，重复取消幂等', () => {
  const order = orderService.createOrder({ cart: cartWith('ebi'), deliveryType: 'delivery', address: ADDRESS });
  const cancelled = orderService.cancelOrder(order.orderNo);
  assert.equal(cancelled.status, ORDER_STATUS.CANCELLED);
  assert.ok(cancelled.cancelledAt);

  const again = orderService.cancelOrder(order.orderNo);
  assert.equal(again.status, ORDER_STATUS.CANCELLED);

  assert.throws(() => orderService.cancelOrder('SS000'), /订单不存在/);
});

test('cancelOrder：待接单（已支付）可取消并原路退款，商家接单后不可取消', async () => {
  const order = orderService.createOrder({ cart: cartWith('ebi'), deliveryType: 'delivery', address: ADDRESS });
  await orderService.payOrder(order.orderNo);
  const cancelled = orderService.cancelOrder(order.orderNo);
  assert.equal(cancelled.status, ORDER_STATUS.CANCELLED);
  assert.equal(cancelled.refundStatus, 'refunded');

  const making = orderService.createOrder({ cart: cartWith('ebi'), deliveryType: 'delivery', address: ADDRESS });
  await orderService.payOrder(making.orderNo);
  orderService.transitionOrder(making.orderNo, ORDER_STATUS.MAKING);
  assert.throws(() => orderService.cancelOrder(making.orderNo), /商家已接单，无法取消/);
});

test('超时未支付：读取时自动置为超时关闭', () => {
  const now = 1700000000000;
  const deadline = now + RULES.payTimeoutMinutes * 60 * 1000;

  const order = orderService.createOrder({ cart: cartWith('ebi'), deliveryType: 'delivery', address: ADDRESS, now: now });
  const before = orderService.getOrder(order.orderNo, deadline - 1);
  assert.equal(before.status, ORDER_STATUS.PENDING_PAY);

  const after = orderService.getOrder(order.orderNo, deadline);
  assert.equal(after.status, ORDER_STATUS.CLOSED);
  assert.equal(after.closedAt, deadline);

  assert.throws(() => orderService.cancelOrder(order.orderNo, deadline), /订单已超时关闭/);
});

test('transitionOrder：履约状态机流转与非法流转拦截', async () => {
  const order = orderService.createOrder({ cart: cartWith('ebi'), deliveryType: 'delivery', address: ADDRESS });
  assert.throws(() => orderService.transitionOrder(order.orderNo, ORDER_STATUS.DELIVERING), /订单状态不可由/);

  await orderService.payOrder(order.orderNo);
  // 待接单不能直接配送，必须先经制作中
  assert.throws(() => orderService.transitionOrder(order.orderNo, ORDER_STATUS.DELIVERING), /订单状态不可由/);
  const making = orderService.transitionOrder(order.orderNo, ORDER_STATUS.MAKING);
  assert.equal(making.status, ORDER_STATUS.MAKING);
  assert.ok(making.acceptedAt);

  const delivering = orderService.transitionOrder(order.orderNo, ORDER_STATUS.DELIVERING);
  assert.equal(delivering.status, ORDER_STATUS.DELIVERING);
  assert.ok(delivering.deliveringAt);

  const completed = orderService.transitionOrder(order.orderNo, ORDER_STATUS.COMPLETED);
  assert.equal(completed.status, ORDER_STATUS.COMPLETED);
  assert.ok(completed.completedAt);

  // 终态幂等返回自身，但不能回退
  assert.equal(orderService.transitionOrder(order.orderNo, ORDER_STATUS.COMPLETED).status, ORDER_STATUS.COMPLETED);
  assert.throws(() => orderService.transitionOrder(order.orderNo, ORDER_STATUS.DELIVERING), /订单状态不可由/);
  assert.throws(() => orderService.transitionOrder(order.orderNo, 'UNKNOWN'), /未知的订单状态/);
  assert.throws(() => orderService.transitionOrder('SS000', ORDER_STATUS.COMPLETED), /订单不存在/);
});

test('transitionOrder：自取订单不能进入配送中，需经制作中→待取餐→完成', async () => {
  const order = orderService.createOrder({ cart: cartWith('miso'), deliveryType: 'pickup', pickupTime: PICKUP_TIME });
  const paid = await orderService.payOrder(order.orderNo);
  assert.match(paid.pickupCode, /^\d{4}$/);
  assert.throws(() => orderService.transitionOrder(order.orderNo, ORDER_STATUS.DELIVERING), /自提订单无需配送/);

  orderService.transitionOrder(order.orderNo, ORDER_STATUS.MAKING);
  const ready = orderService.transitionOrder(order.orderNo, ORDER_STATUS.WAITING_PICKUP);
  assert.equal(ready.status, ORDER_STATUS.WAITING_PICKUP);
  assert.ok(ready.pickupReadyAt);

  const completed = orderService.transitionOrder(order.orderNo, ORDER_STATUS.COMPLETED);
  assert.equal(completed.status, ORDER_STATUS.COMPLETED);
});

test('listOrders：按下单时间倒序，且清理超时订单', () => {
  const now = 1700000000000;
  const first = orderService.createOrder({ cart: cartWith('ebi'), deliveryType: 'delivery', address: ADDRESS, now: now });
  const second = orderService.createOrder({ cart: cartWith('miso'), deliveryType: 'pickup', pickupTime: PICKUP_TIME, now: now + 1000 });

  const list = orderService.listOrders(now + 2000);
  assert.deepEqual(list.map((o) => o.orderNo), [second.orderNo, first.orderNo]);

  const expired = orderService.listOrders(now + RULES.payTimeoutMinutes * 60 * 1000 + 5000);
  assert.equal(expired.find((o) => o.orderNo === first.orderNo).status, ORDER_STATUS.CLOSED);
  assert.equal(expired.find((o) => o.orderNo === second.orderNo).status, ORDER_STATUS.CLOSED);
});

test('全链路：选规格加购 → 选地址 → 下单 → 支付 → 配送 → 完成', async () => {
  const salmon = getDishById('salmon-sashimi');
  const miso = getDishById('miso');
  cartService.addToCart(salmon, [{ groupId: 'portion', optionId: 'p8' }], 1); // 7600
  cartService.addToCart(miso, [], 1); // 1200
  const cart = cartService.loadCart();
  assert.equal(cart.length, 2);

  const addr = addressService.saveAddress(ADDRESS);
  const order = orderService.createOrder({ cart: cart, deliveryType: 'delivery', address: addr, remark: '少放芥末' });
  assert.equal(order.goodsAmount, 8800);
  assert.equal(order.deliveryFee, 0);
  assert.equal(order.totalAmount, 8800);
  assert.equal(order.items[0].specText, '8 片 / 少山葵');

  cartService.clearCart();
  assert.equal(cartService.loadCart().length, 0);

  const paid = await orderService.payOrder(order.orderNo);
  assert.equal(paid.status, ORDER_STATUS.PENDING_ACCEPT);

  orderService.transitionOrder(order.orderNo, ORDER_STATUS.MAKING);
  orderService.transitionOrder(order.orderNo, ORDER_STATUS.DELIVERING);
  const done = orderService.transitionOrder(order.orderNo, ORDER_STATUS.COMPLETED);
  assert.equal(done.status, ORDER_STATUS.COMPLETED);

  const persisted = orderService.getOrder(order.orderNo);
  assert.equal(persisted.status, ORDER_STATUS.COMPLETED);
  assert.equal(persisted.remark, '少放芥末');
});
