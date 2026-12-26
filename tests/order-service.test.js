const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { resetStorage } = require('./helpers/mock-wx');
const orderService = require('../miniprogram/services/order-service');
const cartService = require('../miniprogram/services/cart-service');
const addressService = require('../miniprogram/services/address-service');
const { getDishById } = require('../miniprogram/data/menu');
const { RULES } = require('../miniprogram/config/rules');

const { ORDER_STATUS } = orderService;

const ADDRESS = { name: '张三', phone: '13800138000', detail: '朝阳区望京街道 1 号院' };

beforeEach(() => resetStorage());

function cartWith(dishId, selections, qty) {
  return [require('../miniprogram/utils/cart').createCartItem(getDishById(dishId), selections || [], qty || 1)];
}

test('createOrder：购物车为空抛错', () => {
  assert.throws(() => orderService.createOrder({ cart: [], deliveryType: 'delivery', address: ADDRESS }), /购物车为空/);
});

test('createOrder：外卖未达起送价抛错并提示差额', () => {
  const cart = cartWith('h1'); // 味噌汤 800
  assert.throws(
    () => orderService.createOrder({ cart: cart, deliveryType: 'delivery', address: ADDRESS }),
    /满 30 元起送，还差 22 元/
  );
});

test('createOrder：外卖缺少收货地址抛错', () => {
  const cart = cartWith('s3'); // 3800
  assert.throws(() => orderService.createOrder({ cart: cart, deliveryType: 'delivery', address: null }), /请填写收货人姓名/);
  assert.throws(
    () => orderService.createOrder({ cart: cart, deliveryType: 'delivery', address: { name: '张三', phone: '138', detail: '详细地址五个字' } }),
    /11 位手机号/
  );
});

test('createOrder：外卖订单金额、地址、时限正确', () => {
  const cart = cartWith('s3'); // 3800
  const now = 1700000000000;
  const order = orderService.createOrder({ cart: cart, deliveryType: 'delivery', address: ADDRESS, now: now });

  assert.match(order.orderNo, /^SS\d{18}$/);
  assert.equal(order.status, ORDER_STATUS.PENDING_PAY);
  assert.equal(order.deliveryType, 'delivery');
  assert.equal(order.goodsAmount, 3800);
  assert.equal(order.deliveryFee, 600);
  assert.equal(order.packingFee, 0);
  assert.equal(order.totalAmount, 4400);
  assert.equal(order.count, 1);
  assert.equal(order.address.name, '张三');
  assert.equal(order.pickupStore, null);
  assert.equal(order.createdAt, now);
  assert.equal(order.payDeadline, now + RULES.payTimeoutMinutes * 60 * 1000);
});

test('createOrder：到店自取不校验地址与起送价，免配送费', () => {
  const cart = cartWith('h1'); // 800
  const order = orderService.createOrder({ cart: cart, deliveryType: 'pickup' });
  assert.equal(order.deliveryType, 'pickup');
  assert.equal(order.address, null);
  assert.equal(order.pickupStore.name, '元气寿司');
  assert.equal(order.deliveryFee, 0);
  assert.equal(order.totalAmount, 800);
  assert.equal(order.status, ORDER_STATUS.PENDING_PAY);
});

test('createOrder：满免配送门槛免配送费', () => {
  const cart = cartWith('a3'); // 刺身拼盘 12800
  const order = orderService.createOrder({ cart: cart, deliveryType: 'delivery', address: ADDRESS });
  assert.equal(order.deliveryFee, 0);
  assert.equal(order.totalAmount, 12800);
});

test('createOrder：不信任外部传入金额，备注裁剪到 100 字', () => {
  const cart = cartWith('s3');
  const order = orderService.createOrder({
    cart: cart,
    deliveryType: 'delivery',
    address: ADDRESS,
    remark: '  ' + 'a'.repeat(120),
    totalAmount: 1,
    goodsAmount: 1
  });
  assert.equal(order.totalAmount, 4400);
  assert.equal(order.remark.length, 100);
});

test('payOrder：支付成功流转为已支付，重复支付幂等', async () => {
  const order = orderService.createOrder({ cart: cartWith('s3'), deliveryType: 'delivery', address: ADDRESS });
  const paid = await orderService.payOrder(order.orderNo);
  assert.equal(paid.status, ORDER_STATUS.PAID);
  assert.equal(paid.payChannel, 'mock');
  assert.match(paid.transactionId, /^MOCK\d+$/);
  assert.ok(paid.paidAt);

  const again = await orderService.payOrder(order.orderNo);
  assert.equal(again.status, ORDER_STATUS.PAID);
  assert.equal(again.transactionId, paid.transactionId);
});

test('payOrder：已取消或超时关闭的订单不可支付', async () => {
  const order = orderService.createOrder({ cart: cartWith('s3'), deliveryType: 'delivery', address: ADDRESS });
  orderService.cancelOrder(order.orderNo);
  await assert.rejects(() => orderService.payOrder(order.orderNo), /订单已取消/);

  const now = 1700000000000;
  const timed = orderService.createOrder({ cart: cartWith('s3'), deliveryType: 'delivery', address: ADDRESS, now: now });
  await assert.rejects(
    () => orderService.payOrder(timed.orderNo, { now: now + RULES.payTimeoutMinutes * 60 * 1000 + 1 }),
    /超时关闭/
  );
});

test('cancelOrder：仅待支付可取消，重复取消幂等', () => {
  const order = orderService.createOrder({ cart: cartWith('s3'), deliveryType: 'delivery', address: ADDRESS });
  const cancelled = orderService.cancelOrder(order.orderNo);
  assert.equal(cancelled.status, ORDER_STATUS.CANCELLED);
  assert.ok(cancelled.cancelledAt);

  const again = orderService.cancelOrder(order.orderNo);
  assert.equal(again.status, ORDER_STATUS.CANCELLED);

  assert.throws(() => orderService.cancelOrder('SS000'), /订单不存在/);
});

test('cancelOrder：已支付订单不可取消', async () => {
  const order = orderService.createOrder({ cart: cartWith('s3'), deliveryType: 'delivery', address: ADDRESS });
  await orderService.payOrder(order.orderNo);
  assert.throws(() => orderService.cancelOrder(order.orderNo), /订单已支付，无法取消/);
});

test('超时未支付：读取时自动置为超时关闭', () => {
  const now = 1700000000000;
  const deadline = now + RULES.payTimeoutMinutes * 60 * 1000;

  const order = orderService.createOrder({ cart: cartWith('s3'), deliveryType: 'delivery', address: ADDRESS, now: now });
  const before = orderService.getOrder(order.orderNo, deadline - 1);
  assert.equal(before.status, ORDER_STATUS.PENDING_PAY);

  const after = orderService.getOrder(order.orderNo, deadline);
  assert.equal(after.status, ORDER_STATUS.CLOSED);
  assert.equal(after.closedAt, deadline);

  assert.throws(() => orderService.cancelOrder(order.orderNo, deadline), /订单已超时关闭/);
});

test('transitionOrder：履约状态机流转与非法流转拦截', async () => {
  const order = orderService.createOrder({ cart: cartWith('s3'), deliveryType: 'delivery', address: ADDRESS });
  assert.throws(() => orderService.transitionOrder(order.orderNo, ORDER_STATUS.DELIVERING), /订单状态不可由/);

  await orderService.payOrder(order.orderNo);
  const delivering = orderService.transitionOrder(order.orderNo, ORDER_STATUS.DELIVERING);
  assert.equal(delivering.status, ORDER_STATUS.DELIVERING);

  const completed = orderService.transitionOrder(order.orderNo, ORDER_STATUS.COMPLETED);
  assert.equal(completed.status, ORDER_STATUS.COMPLETED);
  assert.ok(completed.completedAt);

  // 终态幂等返回自身，但不能回退
  assert.equal(orderService.transitionOrder(order.orderNo, ORDER_STATUS.COMPLETED).status, ORDER_STATUS.COMPLETED);
  assert.throws(() => orderService.transitionOrder(order.orderNo, ORDER_STATUS.DELIVERING), /订单状态不可由/);
  assert.throws(() => orderService.transitionOrder(order.orderNo, 'UNKNOWN'), /未知的订单状态/);
  assert.throws(() => orderService.transitionOrder('SS000', ORDER_STATUS.COMPLETED), /订单不存在/);
});

test('transitionOrder：自取订单不能进入配送中，可直接完成', async () => {
  const order = orderService.createOrder({ cart: cartWith('h1'), deliveryType: 'pickup' });
  await orderService.payOrder(order.orderNo);
  assert.throws(() => orderService.transitionOrder(order.orderNo, ORDER_STATUS.DELIVERING), /自提订单无需配送/);

  const completed = orderService.transitionOrder(order.orderNo, ORDER_STATUS.COMPLETED);
  assert.equal(completed.status, ORDER_STATUS.COMPLETED);
});

test('listOrders：按下单时间倒序，且清理超时订单', () => {
  const now = 1700000000000;
  const first = orderService.createOrder({ cart: cartWith('s3'), deliveryType: 'delivery', address: ADDRESS, now: now });
  const second = orderService.createOrder({ cart: cartWith('h1'), deliveryType: 'pickup', now: now + 1000 });

  const list = orderService.listOrders(now + 2000);
  assert.deepEqual(list.map((o) => o.orderNo), [second.orderNo, first.orderNo]);

  const expired = orderService.listOrders(now + RULES.payTimeoutMinutes * 60 * 1000 + 5000);
  assert.equal(expired.find((o) => o.orderNo === first.orderNo).status, ORDER_STATUS.CLOSED);
  assert.equal(expired.find((o) => o.orderNo === second.orderNo).status, ORDER_STATUS.CLOSED);
});

test('全链路：选规格加购 → 选地址 → 下单 → 支付 → 配送 → 完成', async () => {
  const s1 = getDishById('s1');
  const h1 = getDishById('h1');
  cartService.addToCart(s1, [{ groupId: 'portion', optionId: 'plus' }], 1); // 3700
  cartService.addToCart(h1, [], 1); // 800
  const cart = cartService.loadCart();
  assert.equal(cart.length, 2);

  const addr = addressService.saveAddress(ADDRESS);
  const order = orderService.createOrder({ cart: cart, deliveryType: 'delivery', address: addr, remark: '少放芥末' });
  assert.equal(order.goodsAmount, 4500);
  assert.equal(order.deliveryFee, 600);
  assert.equal(order.totalAmount, 5100);
  assert.equal(order.items[0].specText, '加量 3 贯 / 标配山葵');

  cartService.clearCart();
  assert.equal(cartService.loadCart().length, 0);

  const paid = await orderService.payOrder(order.orderNo);
  assert.equal(paid.status, ORDER_STATUS.PAID);

  orderService.transitionOrder(order.orderNo, ORDER_STATUS.DELIVERING);
  const done = orderService.transitionOrder(order.orderNo, ORDER_STATUS.COMPLETED);
  assert.equal(done.status, ORDER_STATUS.COMPLETED);

  const persisted = orderService.getOrder(order.orderNo);
  assert.equal(persisted.status, ORDER_STATUS.COMPLETED);
  assert.equal(persisted.remark, '少放芥末');
});