const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { resetStorage } = require('./helpers/mock-wx');
const menuService = require('../miniprogram/services/menu-service');
const storeService = require('../miniprogram/services/store-service');
const userService = require('../miniprogram/services/user-service');
const couponService = require('../miniprogram/services/coupon-service');
const cartService = require('../miniprogram/services/cart-service');
const orderService = require('../miniprogram/services/order-service');
const cartUtil = require('../miniprogram/utils/cart');
const { DISHES } = require('../miniprogram/data/menu');
const getDishById = (id) => DISHES.find((d) => d.id === id);
const { STORES } = require('../miniprogram/config/rules');

beforeEach(() => resetStorage());

// ---------- 门店服务 ----------

test('store-service：默认国贸店、外卖配送；可切换门店与取餐方式', () => {
  const store = storeService.getCurrentStore();
  assert.equal(store.id, 'guomao');
  assert.equal(store.supportsDelivery, true);
  assert.equal(storeService.getDeliveryType(), 'delivery');

  storeService.setCurrentStore('wangjing');
  assert.equal(storeService.getCurrentStore().id, 'wangjing');
  assert.equal(storeService.getCurrentStore().supportsDelivery, false);

  assert.equal(storeService.setDeliveryType('pickup'), 'pickup');
  assert.equal(storeService.getDeliveryType(), 'pickup');
  assert.equal(storeService.setDeliveryType('whatever'), 'delivery');
  assert.throws(() => storeService.setCurrentStore('ghost'), /门店不存在/);
  assert.equal(STORES.length, 2);
});

// ---------- 用户服务 ----------

test('user-service：未登录返回 null；登录默认昵称；退出登录', async () => {
  assert.equal(userService.getUser(), null);
  const u1 = await userService.login('  ');
  assert.equal(u1.nickname, '食客');
  assert.equal(userService.getUser().nickname, '食客');

  const u2 = await userService.login('  小寿司  ');
  assert.equal(u2.nickname, '小寿司');
  assert.equal(userService.getUser().nickname, '小寿司');

  userService.logout();
  assert.equal(userService.getUser(), null);
});

// ---------- 菜单 / 收藏 ----------

test('menu-service：分类与列表返回默认单价、售罄/下架/规格标记', () => {
  assert.equal(menuService.getCategories().length, 7);
  const all = menuService.listDishes();
  assert.equal(all.length, 20);

  const uni = menuService.getDish('uni');
  assert.equal(uni.soldOut, true);
  assert.equal(uni.onSale, true);
  assert.equal(uni.stockRemaining, 0);

  const tamago = menuService.getDish('tamago');
  assert.equal(tamago.onSale, false);

  const otoro = menuService.getDish('otoro');
  assert.equal(otoro.unitPriceDefault, 7600);
  assert.equal(otoro.hasExtraPrice, true);
  assert.equal(otoro.needsSpecSelection, true);

  const ebi = menuService.getDish('ebi');
  assert.equal(ebi.needsSpecSelection, false);
  assert.equal(ebi.hasExtraPrice, false);
  assert.equal(menuService.getDish('ghost'), null);
});

test('menu-service：收藏增删、列表与去重', () => {
  assert.deepEqual(menuService.getFavorites(), []);
  menuService.addFavorite('otoro');
  menuService.addFavorite('otoro');
  menuService.addFavorite('ebi');
  assert.deepEqual(menuService.getFavorites(), ['otoro', 'ebi']);
  assert.equal(menuService.isFavorite('otoro'), true);
  assert.equal(menuService.getDish('otoro').favorite, true);
  assert.equal(menuService.listFavoriteDishes().length, 2);
  assert.equal(menuService.getDish('otoro').needsSpecSelection, true);

  menuService.removeFavorite('otoro');
  assert.deepEqual(menuService.getFavorites(), ['ebi']);
  assert.equal(menuService.isFavorite('otoro'), false);
  assert.throws(() => menuService.addFavorite('ghost'), /菜品不存在/);
});

test('menu-service：按分类查询与关键词搜索（名称/描述/标签/分类）', () => {
  const chef = menuService.listByCategory('chef');
  assert.deepEqual(chef.map((d) => d.id), ['otoro', 'uni', 'foie', 'sashimi-platter']);

  const sashimi = menuService.searchDishes('刺身').map((d) => d.id);
  assert.equal(sashimi.indexOf('salmon-sashimi') >= 0, true);
  assert.equal(sashimi.indexOf('sashimi-platter') >= 0, true);

  // 多关键词：同时命中山葵? 使用“三文鱼 手握”
  const multi = menuService.searchDishes('三文鱼 手握').map((d) => d.id);
  assert.deepEqual(multi, ['salmon-nigiri']);

  // 大小写不敏感（抹茶/宇治）
  assert.deepEqual(menuService.searchDishes('抹茶').map((d) => d.id), ['matcha']);
  assert.deepEqual(menuService.searchDishes('不存在的词'), []);
  assert.deepEqual(menuService.searchDishes('   '), []);
});

test('menu-service：剩余库存 = 初始库存 - 未取消/未关闭订单占用数量', () => {
  assert.equal(menuService.stockRemaining('ramune'), 6);
  const cart = [cartUtil.createCartItem(getDishById('ramune'), [], 2)];
  const order = orderService.createOrder({ cart: cart, deliveryType: 'pickup', storeId: 'guomao', pickupTime: '12:00' });
  assert.equal(menuService.stockRemaining('ramune'), 4);
  assert.equal(menuService.getDish('ramune').stockRemaining, 4);
  orderService.cancelOrder(order.orderNo);
  assert.equal(menuService.stockRemaining('ramune'), 6);
});

// ---------- 优惠券服务 ----------

test('coupon-service：核销 / 退回 / 已使用状态', () => {
  const counts0 = couponService.summary();
  assert.deepEqual(counts0, { available: 2, used: 0, expired: 1 });

  couponService.markUsed('c128', 'SS001', 1700000000000);
  const used = couponService.getCoupon('c128');
  assert.equal(used.state, 'used');
  assert.equal(used.orderNo, 'SS001');
  assert.equal(used.usedAt, 1700000000000);
  assert.deepEqual(couponService.summary(), { available: 1, used: 1, expired: 1 });
  assert.equal(couponService.listCoupons().length, 3);
  assert.equal(couponService.listCoupons('used').length, 1);

  couponService.releaseForOrder('SS001');
  assert.equal(couponService.getCoupon('c128').state, 'available');
  assert.deepEqual(couponService.summary(), { available: 2, used: 0, expired: 1 });
});

test('coupon-service：validateForUse 区分已过期 / 已使用 / 范围不符 / 未达门槛', () => {
  const cartOtoro = [{ dishId: 'otoro', unitPrice: 7600, qty: 1 }];
  const cartNigiri = [{ dishId: 'salmon-nigiri', unitPrice: 2800, qty: 3 }];

  assert.throws(() => couponService.validateForUse('c100', cartNigiri), /优惠券已过期/);
  assert.throws(() => couponService.validateForUse('ghost', cartNigiri), /优惠券不存在/);
  assert.throws(() => couponService.validateForUse('c68', cartOtoro), /仅限「手握寿司」商品使用/);
  assert.throws(() => couponService.validateForUse('c68', [{ dishId: 'salmon-nigiri', unitPrice: 2800, qty: 2 }]), /未达到优惠券使用门槛/);

  const ok = couponService.validateForUse('c68', cartNigiri);
  assert.equal(ok.id, 'c68');
  assert.equal(ok.scopeCategoryId, 'nigiri');

  couponService.markUsed('c128', 'SS002', 1700000000000);
  assert.throws(() => couponService.validateForUse('c128', cartOtoro), /优惠券已使用/);
});

test('cart-service：reorderFromOrder 跳过下架/售罄/不存在商品并按库存补货', () => {
  const result = cartService.reorderFromOrder({
    items: [
      { dishId: 'ebi', selections: [], qty: 2 },
      { dishId: 'tamago', selections: [], qty: 1 }, // 已下架
      { dishId: 'uni', selections: [], qty: 1 }, // 库存 0，已售罄
      { dishId: 'ghost', selections: [], qty: 1 } // 不存在
    ]
  });
  assert.deepEqual(result, { added: 1, skipped: 3 });
  assert.equal(cartService.countDish('ebi'), 2);

  const again = cartService.reorderFromOrder({ items: [{ dishId: 'ebi', selections: [], qty: 1 }] });
  assert.equal(again.added, 1);
  assert.equal(cartService.countDish('ebi'), 3);

  assert.deepEqual(cartService.reorderFromOrder(null), { added: 0, skipped: 0 });
});

test('coupon-service：listCouponOptions 计算可用性、不可用原因与选中态', () => {
  const nigiriItems = [{ dishId: 'salmon-nigiri', unitPrice: 2800, qty: 3 }];
  const opts = couponService.listCouponOptions(nigiriItems, 'c68');
  const c68 = opts.find((o) => o.id === 'c68');
  assert.equal(c68.usable, true);
  assert.equal(c68.selected, true);
  assert.match(c68.amountText, /^¥/);
  const c100 = opts.find((o) => o.id === 'c100');
  assert.equal(c100.usable, false);
  assert.equal(c100.reason, '已过期');

  const low = couponService.listCouponOptions([{ dishId: 'ebi', unitPrice: 3200, qty: 1 }], '');
  assert.equal(low.find((o) => o.id === 'c128').usable, false);
  assert.equal(low.find((o) => o.id === 'c68').selected, false);
});