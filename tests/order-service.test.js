const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { resetStorage } = require('./helpers/mock-wx');
const orderService = require('../miniprogram/services/order-service');
const cartService = require('../miniprogram/services/cart-service');
const cartUtil = require('../miniprogram/utils/cart');
const addressService = require('../miniprogram/services/address-service');
const menuService = require('../miniprogram/services/menu-service');
const couponService = require('../miniprogram/services/coupon-service');
const { DISHES } = require('../miniprogram/data/menu');
const getDishById = (id) => DISHES.find((d) => d.id === id);
const { RULES } = require('../miniprogram/config/rules');

const { ORDER_STATUS, statusText } = require('../miniprogram/config/rules');

const ADDRESS = { name: '张三', phone: '13800138000', detail: '朝阳区望京街道 1 号院' };
const PICKUP_TIME = '12:00';

beforeEach(() => resetStorage());

function cartWith(dishId, selections, qty) {
  return [cartUtil.createCartItem(getDishById(dishId), selections || [], qty || 1)];
}

function pickupParams(cart, extra) {
  return Object.assign({ cart: cart, deliveryType: 'pickup', storeId: 'guomao', pickupTime: PICKUP_TIME }, extra || {});
}

function deliveryParams(cart, extra) {
  return Object.assign({ cart: cart, deliveryType: 'delivery', storeId: 'guomao', address: ADDRESS }, extra || {});
}

// ---------- 创建订单校验 ----------

test('createOrder：购物车为空抛错', () => {
  assert.throws(() => orderService.createOrder({ cart: [], deliveryType: 'delivery', address: ADDRESS }), /购物车为空/);
});

test('createOrder：外卖未达起送价抛错并提示差额', () => {
  const cart = cartWith('miso'); // 味噌汤 1200
  assert.throws(() => orderService.createOrder(deliveryParams(cart)), /满 30 元起送，还差 18 元/);
});

test('createOrder：外卖缺少或无效收货地址抛错', () => {
  const cart = cartWith('ebi'); // 3200
  assert.throws(() => orderService.createOrder({ cart: cart, deliveryType: 'delivery', storeId: 'guomao', address: null }), /请填写收货人姓名/);
  assert.throws(
    () => orderService.createOrder({ cart: cart, deliveryType: 'delivery', storeId: 'guomao', address: { name: '张三', phone: '138', detail: '详细地址五个字' } }),
    /11 位手机号/
  );
});

test('createOrder：到店自取必须选择取餐时间，未选抛错', () => {
  const cart = cartWith('miso');
  assert.throws(() => orderService.createOrder({ cart: cart, deliveryType: 'pickup', storeId: 'guomao' }), /请选择取餐时间/);
  assert.throws(() => orderService.createOrder({ cart: cart, deliveryType: 'pickup', storeId: 'guomao', pickupTime: '   ' }), /请选择取餐时间/);
});

test('createOrder：到店自取联系人手机号格式校验', () => {
  const cart = cartWith('miso');
  assert.throws(() => orderService.createOrder(pickupParams(cart, { contact: { name: '李四', phone: '123' } })), /11 位联系手机号/);
});

test('createOrder：外卖订单金额、门店、时限正确', () => {
  const cart = cartWith('ebi'); // 3200
  const now = 1700000000000;
  const order = orderService.createOrder(deliveryParams(cart, { now: now }));

  assert.match(order.orderNo, /^SS\d{18}$/);
  assert.equal(order.status, ORDER_STATUS.PENDING_PAY);
  assert.equal(order.statusText, '待付款');
  assert.equal(order.deliveryType, 'delivery');
  assert.equal(order.storeId, 'guomao');
  assert.equal(order.storeName, '鮨 · 松本（国贸店）');
  assert.equal(order.goodsAmount, 3200);
  assert.equal(order.deliveryFee, 600);
  assert.equal(order.packingFee, 0);
  assert.equal(order.totalAmount, 3800);
  assert.equal(order.count, 1);
  assert.equal(order.address.name, '张三');
  assert.equal(order.pickupStore, null);
  assert.equal(order.deliveryTime, '尽快送达');
  assert.equal(order.pickupCode, null);
  assert.equal(order.createdAt, now);
  assert.equal(order.payDeadline, now + RULES.payTimeoutMinutes * 60 * 1000);
  assert.equal(order.estimatedAt, now + 40 * 60 * 1000);
});

test('createOrder：到店自取不校验地址与起送价，免配送费，记录取餐门店与时间', () => {
  const cart = cartWith('miso'); // 1200
  const order = orderService.createOrder(pickupParams(cart));
  assert.equal(order.deliveryType, 'pickup');
  assert.equal(order.address, null);
  assert.equal(order.pickupStore.name, '鮨 · 松本（国贸店）');
  assert.equal(order.pickupTime, '12:00');
  assert.equal(order.contact.name, '食客');
  assert.equal(order.deliveryFee, 0);
  assert.equal(order.totalAmount, 1200);
  assert.equal(order.pickupCode, null); // 支付后才生成取餐码
  assert.equal(order.status, ORDER_STATUS.PENDING_PAY);
});

test('createOrder：外卖指定配送时间', () => {
  const order = orderService.createOrder(deliveryParams(cartWith('ebi'), { deliveryTime: '12:00-12:30' }));
  assert.equal(order.deliveryTime, '12:00-12:30');
});

test('createOrder：满免配送门槛免配送费', () => {
  const cart = cartWith('sashimi-platter'); // 刺身拼盘 6800
  const order = orderService.createOrder(deliveryParams(cart));
  assert.equal(order.deliveryFee, 0);
  assert.equal(order.totalAmount, 6800);
});

test('createOrder：不信任外部传入金额，备注裁剪到 100 字', () => {
  const cart = cartWith('ebi');
  const order = orderService.createOrder(
    deliveryParams(cart, { remark: '  ' + 'a'.repeat(120), totalAmount: 1, goodsAmount: 1 })
  );
  assert.equal(order.totalAmount, 3800);
  assert.equal(order.remark.length, 100);
});

// ---------- 上下架 / 售罄 / 库存 / 门店限制 ----------

test('createOrder：下架商品不能下单', () => {
  const cart = cartWith('tamago'); // 玉子烧手握 onSale=false
  assert.throws(() => orderService.createOrder(pickupParams(cart)), /商品「玉子烧手握」已下架/);
});

test('createOrder：售罄商品不能下单', () => {
  const cart = cartWith('uni'); // 海胆军舰卷 stock=0
  assert.throws(() => orderService.createOrder(pickupParams(cart)), /商品「海胆军舰卷」已售罄/);
});

test('createOrder：库存不足提示剩余份数，下单扣减库存，取消后回补', () => {
  assert.equal(menuService.stockRemaining('ramune'), 6);
  const first = orderService.createOrder(pickupParams(cartWith('ramune', [], 4)));
  assert.equal(menuService.stockRemaining('ramune'), 2);

  assert.throws(() => orderService.createOrder(pickupParams(cartWith('ramune', [], 3))), /「波子汽水」库存不足，仅剩 2 份/);

  orderService.cancelOrder(first.orderNo);
  assert.equal(menuService.stockRemaining('ramune'), 6);
  // 回补后可再次下单 6 份
  const again = orderService.createOrder(pickupParams(cartWith('ramune', [], 6)));
  assert.equal(again.count, 6);
  assert.equal(menuService.stockRemaining('ramune'), 0);
  // 售罄后继续下单提示已售罄
  assert.throws(() => orderService.createOrder(pickupParams(cartWith('ramune', [], 1))), /商品「波子汽水」已售罄/);
});

test('createOrder：同一菜品多规格合并累计校验库存', () => {
  // 蓝鳍大腹手握寿司 stock=12：1 贯 × 7 + 2 贯 × 6 = 13 > 12
  const cart = [
    cartUtil.createCartItem(getDishById('otoro'), [{ groupId: 'portion', optionId: 'p1' }], 7),
    cartUtil.createCartItem(getDishById('otoro'), [{ groupId: 'portion', optionId: 'p2' }], 6)
  ];
  assert.throws(() => orderService.createOrder(pickupParams(cart)), /「蓝鳍大腹手握寿司」库存不足，仅剩 12 份/);
});

test('createOrder：望京店不支持配送，仅支持到店自取', () => {
  const cart = cartWith('ebi');
  assert.throws(
    () => orderService.createOrder({ cart: cart, deliveryType: 'delivery', storeId: 'wangjing', address: ADDRESS }),
    /当前门店不支持配送，请切换门店或选择到店自取/
  );
  const order = orderService.createOrder({ cart: cart, deliveryType: 'pickup', storeId: 'wangjing', pickupTime: PICKUP_TIME });
  assert.equal(order.storeId, 'wangjing');
  assert.equal(order.storeName, '鮨 · 松本（望京店）');
  assert.equal(order.estimatedAt - order.createdAt, 25 * 60 * 1000);
});

test('createOrder：不存在的门店抛错', () => {
  assert.throws(() => orderService.createOrder(pickupParams(cartWith('miso'), { storeId: 'ghost' })), /门店不存在/);
});

// ---------- 优惠券 ----------

test('createOrder：分类限定券仅限对应分类商品使用，不满足时不可用', () => {
  const cart = cartWith('otoro', [{ groupId: 'portion', optionId: 'p1' }], 2); // 7600，主厨推荐
  assert.throws(() => orderService.createOrder(pickupParams(cart, { couponId: 'c68' })), /仅限「手握寿司」商品使用/);
});

test('createOrder：优惠券未达门槛不可用', () => {
  const cart = cartWith('salmon-nigiri', [], 2); // 5600 < 6800
  assert.throws(() => orderService.createOrder(pickupParams(cart, { couponId: 'c68' })), /未达到优惠券使用门槛/);
});

test('createOrder：使用优惠券抵扣并核销，取消后优惠券退回', () => {
  const cart = cartWith('salmon-nigiri', [], 3); // 手握寿司 8400
  const order = orderService.createOrder(pickupParams(cart, { couponId: 'c68' }));
  assert.equal(order.couponId, 'c68');
  assert.equal(order.couponDiscount, 600);
  assert.equal(order.goodsAmount, 8400);
  assert.equal(order.totalAmount, 7800);
  assert.equal(couponService.getCoupon('c68').state, 'used');
  assert.throws(() => orderService.createOrder(pickupParams(cart, { couponId: 'c68' })), /优惠券已使用/);

  orderService.cancelOrder(order.orderNo);
  assert.equal(couponService.getCoupon('c68').state, 'available');
});

test('createOrder：外卖满减优惠与免配送费叠加', () => {
  // 蓝鳍大腹 2 贯 × 2 = 15200；满 128 减 12；满 68 免配送费
  const cart = cartWith('otoro', [{ groupId: 'portion', optionId: 'p2' }], 2);
  const order = orderService.createOrder(deliveryParams(cart, { couponId: 'c128' }));
  assert.equal(order.goodsAmount, 15200);
  assert.equal(order.deliveryFee, 0);
  assert.equal(order.couponDiscount, 1200);
  assert.equal(order.totalAmount, 14000);
});

// ---------- 支付 / 取消 / 拒单 / 流转 ----------

test('payOrder：支付成功进入待接单，自取订单生成 4 位取餐码，重复支付幂等', async () => {
  const order = orderService.createOrder(pickupParams(cartWith('miso')));
  const paid = await orderService.payOrder(order.orderNo, { channel: 'wechat' });
  assert.equal(paid.status, ORDER_STATUS.PENDING_ACCEPT);
  assert.equal(paid.statusText, '待接单');
  assert.equal(paid.payChannel, 'wechat');
  assert.match(paid.transactionId, /^MOCK\d+$/);
  assert.ok(paid.paidAt);
  assert.match(paid.pickupCode, /^\d{4}$/);

  const again = await orderService.payOrder(order.orderNo);
  assert.equal(again.status, ORDER_STATUS.PENDING_ACCEPT);
  assert.equal(again.transactionId, paid.transactionId);
  assert.equal(again.pickupCode, paid.pickupCode);
});

test('payOrder：外卖订单支付后不生成取餐码', async () => {
  const order = orderService.createOrder(deliveryParams(cartWith('ebi')));
  const paid = await orderService.payOrder(order.orderNo, { channel: 'alipay' });
  assert.equal(paid.status, ORDER_STATUS.PENDING_ACCEPT);
  assert.equal(paid.payChannel, 'alipay');
  assert.equal(paid.pickupCode, null);
});

test('payOrder：模拟支付失败（simulateFail）订单保持待付款，可重新支付成功', async () => {
  const order = orderService.createOrder(deliveryParams(cartWith('ebi')));
  await assert.rejects(() => orderService.payOrder(order.orderNo, { channel: 'wechat', simulateFail: true }), /支付失败/);
  const still = orderService.getOrder(order.orderNo);
  assert.equal(still.status, ORDER_STATUS.PENDING_PAY);
  assert.equal(still.paidAt, null);

  const paid = await orderService.payOrder(order.orderNo, { channel: 'wechat' });
  assert.equal(paid.status, ORDER_STATUS.PENDING_ACCEPT);
  assert.ok(paid.paidAt);
});

test('payOrder：已取消或超时关闭的订单不可支付', async () => {
  const order = orderService.createOrder(deliveryParams(cartWith('ebi')));
  orderService.cancelOrder(order.orderNo);
  await assert.rejects(() => orderService.payOrder(order.orderNo), /订单已取消/);

  const now = 1700000000000;
  const timed = orderService.createOrder(deliveryParams(cartWith('ebi'), { now: now }));
  await assert.rejects(
    () => orderService.payOrder(timed.orderNo, { now: now + RULES.payTimeoutMinutes * 60 * 1000 + 1 }),
    /订单已取消/
  );
});

test('cancelOrder：待付款可取消，未退款；重复取消幂等；取消回补库存', () => {
  const order = orderService.createOrder(pickupParams(cartWith('miso')));
  assert.equal(menuService.stockRemaining('miso'), 29);
  const cancelled = orderService.cancelOrder(order.orderNo);
  assert.equal(cancelled.status, ORDER_STATUS.CANCELLED);
  assert.equal(cancelled.cancelledBy, 'user');
  assert.equal(cancelled.refundStatus, 'none');
  assert.ok(cancelled.cancelledAt);
  assert.equal(menuService.stockRemaining('miso'), 30);

  const again = orderService.cancelOrder(order.orderNo);
  assert.equal(again.status, ORDER_STATUS.CANCELLED);

  assert.throws(() => orderService.cancelOrder('SS000'), /订单不存在/);
});

test('cancelOrder：待接单（已支付）可取消，模拟原路退款并退回优惠券', async () => {
  const cart = cartWith('salmon-nigiri', [], 3);
  const order = orderService.createOrder(pickupParams(cart, { couponId: 'c68' }));
  await orderService.payOrder(order.orderNo);

  const cancelled = orderService.cancelOrder(order.orderNo);
  assert.equal(cancelled.status, ORDER_STATUS.CANCELLED);
  assert.equal(cancelled.refundStatus, 'refunded');
  assert.ok(cancelled.refundedAt);
  assert.equal(cancelled.refundStatusText, '已原路退款');
  assert.equal(couponService.getCoupon('c68').state, 'available');
  assert.equal(menuService.stockRemaining('salmon-nigiri'), 20);
  void cart;
});

test('cancelOrder：制作中/待取餐可取消；配送中/已完成不可取消', async () => {
  const making = orderService.createOrder(deliveryParams(cartWith('ebi')));
  await orderService.payOrder(making.orderNo);
  orderService.transitionOrder(making.orderNo, ORDER_STATUS.MAKING);
  const cancelledMaking = orderService.cancelOrder(making.orderNo);
  assert.equal(cancelledMaking.status, ORDER_STATUS.CANCELLED);
  assert.equal(cancelledMaking.refundStatus, 'refunded');

  const waiting = orderService.createOrder(pickupParams(cartWith('miso')));
  await orderService.payOrder(waiting.orderNo);
  orderService.transitionOrder(waiting.orderNo, ORDER_STATUS.MAKING);
  orderService.transitionOrder(waiting.orderNo, ORDER_STATUS.WAITING_PICKUP);
  const cancelledWaiting = orderService.cancelOrder(waiting.orderNo);
  assert.equal(cancelledWaiting.status, ORDER_STATUS.CANCELLED);
  assert.equal(cancelledWaiting.refundStatus, 'refunded');

  const delivering = orderService.createOrder(deliveryParams(cartWith('ebi')));
  await orderService.payOrder(delivering.orderNo);
  orderService.transitionOrder(delivering.orderNo, ORDER_STATUS.MAKING);
  orderService.transitionOrder(delivering.orderNo, ORDER_STATUS.DELIVERING);
  assert.throws(() => orderService.cancelOrder(delivering.orderNo), /当前订单状态无法取消，请联系商家/);

  orderService.transitionOrder(delivering.orderNo, ORDER_STATUS.COMPLETED);
  assert.throws(() => orderService.cancelOrder(delivering.orderNo), /订单已完成，无法取消/);
});

test('rejectOrder：商家拒单必须填写原因；仅待接单可拒单；模拟退款并回补库存/优惠券', async () => {
  const cart = cartWith('salmon-nigiri', [], 3);
  const order = orderService.createOrder(pickupParams(cart, { couponId: 'c68' }));
  assert.throws(() => orderService.rejectOrder(order.orderNo, '  '), /请填写拒单原因/);

  await orderService.payOrder(order.orderNo);
  const rejected = orderService.rejectOrder(order.orderNo, '食材售罄，无法制作');
  assert.equal(rejected.status, ORDER_STATUS.CANCELLED);
  assert.equal(rejected.cancelledBy, 'merchant');
  assert.equal(rejected.cancelReason, '食材售罄，无法制作');
  assert.equal(rejected.refundStatus, 'refunded');
  assert.equal(menuService.stockRemaining('salmon-nigiri'), 20);
  assert.equal(couponService.getCoupon('c68').state, 'available');

  // 再次拒单幂等
  assert.equal(orderService.rejectOrder(order.orderNo, '其他').status, ORDER_STATUS.CANCELLED);
});

test('rejectOrder：非待接单状态不能拒单', async () => {
  const order = orderService.createOrder(deliveryParams(cartWith('ebi')));
  await orderService.payOrder(order.orderNo);
  orderService.transitionOrder(order.orderNo, ORDER_STATUS.MAKING);
  assert.throws(() => orderService.rejectOrder(order.orderNo, '原因'), /仅待接单订单可以拒单/);
});

test('订单状态流转：外卖 待接单 → 制作中 → 配送中 → 已完成', async () => {
  const order = orderService.createOrder(deliveryParams(cartWith('ebi')));
  assert.throws(() => orderService.transitionOrder(order.orderNo, ORDER_STATUS.MAKING), /订单状态不可由/);

  await orderService.payOrder(order.orderNo);
  const making = orderService.transitionOrder(order.orderNo, ORDER_STATUS.MAKING);
  assert.equal(making.status, ORDER_STATUS.MAKING);
  assert.ok(making.acceptedAt);
  assert.throws(() => orderService.transitionOrder(order.orderNo, ORDER_STATUS.WAITING_PICKUP), /外卖订单请选择配送中/);

  const delivering = orderService.transitionOrder(order.orderNo, ORDER_STATUS.DELIVERING);
  assert.equal(delivering.status, ORDER_STATUS.DELIVERING);
  assert.equal(delivering.statusText, '配送中');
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

test('订单状态流转：自取 待接单 → 制作中 → 待取餐 → 已完成；不能进入配送中', async () => {
  const order = orderService.createOrder(pickupParams(cartWith('miso')));
  await orderService.payOrder(order.orderNo);
  orderService.transitionOrder(order.orderNo, ORDER_STATUS.MAKING);
  assert.throws(() => orderService.transitionOrder(order.orderNo, ORDER_STATUS.DELIVERING), /自提订单无需配送/);

  const ready = orderService.transitionOrder(order.orderNo, ORDER_STATUS.WAITING_PICKUP);
  assert.equal(ready.status, ORDER_STATUS.WAITING_PICKUP);
  assert.equal(ready.statusText, '待取餐');
  assert.ok(ready.pickupReadyAt);

  const completed = orderService.transitionOrder(order.orderNo, ORDER_STATUS.COMPLETED);
  assert.equal(completed.status, ORDER_STATUS.COMPLETED);
});

// ---------- 超时 / 列表筛选 ----------

test('超时未支付：读取时自动置为超时关闭，回补库存并退回优惠券', () => {
  const now = 1700000000000;
  const deadline = now + RULES.payTimeoutMinutes * 60 * 1000;

  const cart = cartWith('salmon-nigiri', [], 3);
  const order = orderService.createOrder(pickupParams(cart, { now: now, couponId: 'c68' }));
  assert.equal(menuService.stockRemaining('salmon-nigiri'), 17);
  assert.equal(couponService.getCoupon('c68').state, 'used');

  const before = orderService.getOrder(order.orderNo, deadline - 1);
  assert.equal(before.status, ORDER_STATUS.PENDING_PAY);

  const after = orderService.getOrder(order.orderNo, deadline);
  assert.equal(after.status, ORDER_STATUS.CLOSED);
  assert.equal(after.statusText, '已取消');
  assert.equal(after.closedAt, deadline);
  assert.equal(menuService.stockRemaining('salmon-nigiri'), 20);
  assert.equal(couponService.getCoupon('c68').state, 'available');

  assert.throws(() => orderService.cancelOrder(order.orderNo, deadline), /订单已取消/);
});

test('listOrders：按下单时间倒序，且按状态 Tab 筛选（全部/待付款/待取餐/配送中/已完成/已取消）', async () => {
  const now = 1700000000000;
  const o1 = orderService.createOrder(deliveryParams(cartWith('ebi'), { now: now })); // 待付款
  const o2 = orderService.createOrder(pickupParams(cartWith('miso'), { now: now + 1000 })); // 待付款
  const o3 = orderService.createOrder(deliveryParams(cartWith('salmon-sashimi'), { now: now + 2000 }));
  const o4 = orderService.createOrder(deliveryParams(cartWith('salmon-roll'), { now: now + 3000 }));
  const o5 = orderService.createOrder(pickupParams(cartWith('edamame'), { now: now + 4000 }));

  const all = orderService.listOrders(now + 5000);
  assert.deepEqual(all.map((o) => o.orderNo), [o5.orderNo, o4.orderNo, o3.orderNo, o2.orderNo, o1.orderNo]);
  assert.equal(all.every((o) => typeof o.statusText === 'string' && o.statusText.length > 0), true);

  // o3：接单→配送中；o4：接单→配送中→完成；o5：接单→制作中；o1：取消
  await orderService.payOrder(o3.orderNo, { now: now + 5000 });
  orderService.transitionOrder(o3.orderNo, ORDER_STATUS.MAKING, now + 6000);
  orderService.transitionOrder(o3.orderNo, ORDER_STATUS.DELIVERING, now + 7000);

  await orderService.payOrder(o4.orderNo, { now: now + 5000 });
  orderService.transitionOrder(o4.orderNo, ORDER_STATUS.MAKING, now + 6000);
  orderService.transitionOrder(o4.orderNo, ORDER_STATUS.DELIVERING, now + 7000);
  orderService.transitionOrder(o4.orderNo, ORDER_STATUS.COMPLETED, now + 8000);

  await orderService.payOrder(o5.orderNo, { now: now + 5000 });
  orderService.transitionOrder(o5.orderNo, ORDER_STATUS.MAKING, now + 6000);

  orderService.cancelOrder(o1.orderNo, now + 5000);

  const t = now + 9000;
  assert.deepEqual(orderService.listOrders(t, 'pending').map((o) => o.orderNo), [o2.orderNo]);
  // 待取餐 Tab 包含待接单/制作中/待取餐
  assert.deepEqual(orderService.listOrders(t, 'awaiting').map((o) => o.orderNo).sort(), [o5.orderNo].sort());
  assert.deepEqual(orderService.listOrders(t, 'delivering').map((o) => o.orderNo), [o3.orderNo]);
  assert.deepEqual(orderService.listOrders(t, 'done').map((o) => o.orderNo), [o4.orderNo]);
  assert.deepEqual(orderService.listOrders(t, 'closed').map((o) => o.orderNo), [o1.orderNo]);

  // 列表接口返回 statusText / refundStatusText
  const closed = orderService.listOrders(t, 'closed')[0];
  assert.equal(closed.statusText, '已取消');
  assert.equal(closed.refundStatusText, '');
});

// ---------- 评价 / 售后 ----------

test('reviewOrder：仅已完成订单可评价；总体评分必选；已评价不可重复', async () => {
  const order = orderService.createOrder(deliveryParams(cartWith('ebi')));
  assert.throws(() => orderService.reviewOrder(order.orderNo, { rating: 5 }), /订单完成后才能评价/);

  await orderService.payOrder(order.orderNo);
  orderService.transitionOrder(order.orderNo, ORDER_STATUS.MAKING);
  orderService.transitionOrder(order.orderNo, ORDER_STATUS.DELIVERING);
  orderService.transitionOrder(order.orderNo, ORDER_STATUS.COMPLETED);

  assert.throws(() => orderService.reviewOrder(order.orderNo, {}), /请选择总体评分/);
  assert.throws(() => orderService.reviewOrder(order.orderNo, { rating: 6 }), /总体评分需为 1-5 星/);

  const reviewed = orderService.reviewOrder(order.orderNo, {
    rating: 5,
    taste: 4,
    packaging: 5,
    service: 4,
    content: '  很新鲜  ',
    images: ['a.jpg', 'b.jpg', 'c.jpg', 'd.jpg'],
    anonymous: true
  });
  assert.equal(reviewed.reviewed, true);
  assert.equal(reviewed.review.rating, 5);
  assert.equal(reviewed.review.taste, 4);
  assert.equal(reviewed.review.content, '很新鲜');
  assert.equal(reviewed.review.images.length, 3); // 最多 3 张
  assert.equal(reviewed.review.anonymous, true);
  assert.ok(reviewed.review.createdAt);

  assert.throws(() => orderService.reviewOrder(order.orderNo, { rating: 4 }), /该订单已评价/);
});

test('applyAfterSale：状态校验、原因必填、审核中禁止重复申请', async () => {
  const order = orderService.createOrder(deliveryParams(cartWith('ebi')));
  assert.throws(() => orderService.applyAfterSale(order.orderNo, { reason: '少送' }), /订单完成后才能申请售后/);

  await orderService.payOrder(order.orderNo);
  assert.throws(() => orderService.applyAfterSale(order.orderNo, { reason: '少送一份' }), /订单完成后才能申请售后/);

  orderService.transitionOrder(order.orderNo, ORDER_STATUS.MAKING);
  orderService.transitionOrder(order.orderNo, ORDER_STATUS.DELIVERING);
  orderService.transitionOrder(order.orderNo, ORDER_STATUS.COMPLETED);
  assert.throws(() => orderService.applyAfterSale(order.orderNo, { reason: '  ' }), /请填写售后原因/);

  const applied = orderService.applyAfterSale(order.orderNo, { type: '仅退款', reason: '少送一份' });
  assert.equal(applied.afterSale.status, 'pending');
  assert.equal(applied.afterSale.type, '仅退款');
  assert.equal(applied.afterSale.reason, '少送一份');
  assert.equal(applied.afterSale.progressText, '商家审核中');

  assert.throws(() => orderService.applyAfterSale(order.orderNo, { reason: '再次申请' }), /售后审核中，请勿重复申请/);

  // 已取消订单不支持售后
  const other = orderService.createOrder(deliveryParams(cartWith('ebi')));
  orderService.cancelOrder(other.orderNo);
  assert.throws(() => orderService.applyAfterSale(other.orderNo, { reason: '少送' }), /订单完成后才能申请售后/);
});

// ---------- 全链路 ----------

test('全链路：选规格加购 → 选地址 → 下单（用券）→ 支付 → 配送 → 完成 → 评价 → 售后', async () => {
  // 蓝鳍大腹 3 贯 11400 + 味噌汤 × 2 = 2400 → 商品 13800，满 128 减 12，满 68 免配送费
  cartService.addToCart(getDishById('otoro'), [{ groupId: 'portion', optionId: 'p3' }, { groupId: 'note', optionId: 'no-soy' }], 1);
  cartService.addToCart(getDishById('miso'), [], 2);
  const cart = cartService.loadCart();
  assert.equal(cart.length, 2);
  assert.equal(cart[0].specText, '3 贯 / 不要酱油');

  const addr = addressService.saveAddress(ADDRESS);
  const order = orderService.createOrder(deliveryParams(cart, { address: addr, remark: '少放芥末', couponId: 'c128' }));
  assert.equal(order.goodsAmount, 13800);
  assert.equal(order.deliveryFee, 0);
  assert.equal(order.couponDiscount, 1200);
  assert.equal(order.totalAmount, 12600);
  assert.equal(order.items[0].specText, '3 贯 / 不要酱油');
  assert.equal(order.items[0].subtotal, 11400);

  cartService.clearCart();
  assert.equal(cartService.loadCart().length, 0);

  const paid = await orderService.payOrder(order.orderNo, { channel: 'wechat' });
  assert.equal(paid.status, ORDER_STATUS.PENDING_ACCEPT);
  assert.equal(paid.statusText, '待接单');

  orderService.transitionOrder(order.orderNo, ORDER_STATUS.MAKING);
  orderService.transitionOrder(order.orderNo, ORDER_STATUS.DELIVERING);
  const done = orderService.transitionOrder(order.orderNo, ORDER_STATUS.COMPLETED);
  assert.equal(done.status, ORDER_STATUS.COMPLETED);
  assert.equal(statusText(done), '已完成');

  const reviewed = orderService.reviewOrder(order.orderNo, { rating: 5, content: '好吃' });
  assert.equal(reviewed.reviewed, true);

  const after = orderService.applyAfterSale(order.orderNo, { type: '补发餐品', reason: '包装破损' });
  assert.equal(after.afterSale.status, 'pending');

  const persisted = orderService.getOrder(order.orderNo);
  assert.equal(persisted.status, ORDER_STATUS.COMPLETED);
  assert.equal(persisted.remark, '少放芥末');
  assert.equal(persisted.review.content, '好吃');
  assert.equal(persisted.afterSale.reason, '包装破损');
});