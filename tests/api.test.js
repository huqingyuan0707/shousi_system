const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');

const { resetStorage } = require('./helpers/mock-wx');
const rules = require('../miniprogram/config/rules');
const orderService = require('../miniprogram/services/order-service');
const menuService = require('../miniprogram/services/menu-service');
const cartUtil = require('../miniprogram/utils/cart');
const { getDishById } = require('../miniprogram/utils/pricing');

const ADDRESS = { name: '张三', phone: '13800138000', detail: '朝阳区望京街道 1 号院' };
const TS = 1700000000000;

let handler = null;

beforeEach(() => {
  resetStorage();
  rules.API_CONFIG.baseUrl = '';
  rules.API_CONFIG.mode = 'auto';
  handler = null;
  wx.request = (opts) => {
    const r = handler ? handler(opts) : null;
    if (!r) {
      if (opts.fail) opts.fail({ errMsg: 'request:fail no stub' });
      return;
    }
    if (r.fail) {
      if (opts.fail) opts.fail(r.fail);
      return;
    }
    if (opts.success) opts.success({ statusCode: r.statusCode || 200, data: r.data });
  };
});

afterEach(() => {
  delete wx.request;
  rules.API_CONFIG.baseUrl = '';
  rules.API_CONFIG.mode = 'auto';
});

function cartWith(dishId, qty) {
  return [cartUtil.createCartItem(getDishById(dishId), [], qty || 1)];
}

// 与服务端 _present 后的订单同构的响应夹具
function serverOrder(over) {
  return Object.assign(
    {
      orderNo: 'SSAPI0001',
      status: 'PENDING_PAY',
      statusText: '待付款',
      deliveryType: 'delivery',
      storeId: 'guomao',
      storeName: '鮨 · 松本（国贸店）',
      items: [
        {
          key: 'ebi',
          dishId: 'ebi',
          name: '鲜虾寿司',
          image: '',
          specText: '默认规格',
          selections: [],
          unitPrice: 3200,
          qty: 1,
          subtotal: 3200
        }
      ],
      count: 1,
      goodsAmount: 3200,
      packingFee: 0,
      deliveryFee: 600,
      couponId: null,
      couponTitle: null,
      couponDiscount: 0,
      totalAmount: 3800,
      address: ADDRESS,
      contact: null,
      pickupStore: null,
      pickupCode: null,
      pickupTime: null,
      deliveryTime: '尽快送达',
      remark: '',
      createdAt: TS,
      estimatedAt: TS + 2400000,
      payDeadline: TS + 900000,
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
      refundStatusText: '',
      reviewed: false,
      review: null,
      afterSale: null,
      updatedAt: TS
    },
    over || {}
  );
}

test('submitOrder：未配置后端时兜底本地创建', async () => {
  const order = await orderService.submitOrder({ cart: cartWith('ebi'), deliveryType: 'delivery', address: ADDRESS });
  assert.equal(order.status, 'PENDING_PAY');
  assert.equal(order.totalAmount, 3800);
  assert.ok(orderService.getOrder(order.orderNo));
});

test('submitOrder：启用后端时走 /api/orders 并合并进本地缓存', async () => {
  rules.API_CONFIG.baseUrl = 'http://api.test';
  handler = (opts) => {
    assert.match(opts.url, /\/api\/orders$/);
    return { data: serverOrder() };
  };
  const order = await orderService.submitOrder({ cart: cartWith('ebi'), deliveryType: 'delivery', address: ADDRESS });
  assert.equal(order.orderNo, 'SSAPI0001');
  assert.equal(order.statusText, '待付款');
  assert.equal(order.items[0].icon, '🍣'); // 服务端条目无 icon 时 present 补占位
  assert.ok(orderService.getOrder('SSAPI0001'));
});

test('submitOrder：服务端业务错误原样抛出且不兜底本地创建', async () => {
  rules.API_CONFIG.baseUrl = 'http://api.test';
  handler = () => ({ statusCode: 400, data: { detail: '外卖配送满 30 元起送，还差 18 元' } });
  await assert.rejects(
    () => orderService.submitOrder({ cart: cartWith('miso'), deliveryType: 'delivery', address: ADDRESS }),
    /还差 18 元/
  );
  assert.equal(orderService.listOrders().length, 0);
});

test('submitOrder：网络失败时兜底本地创建', async () => {
  rules.API_CONFIG.baseUrl = 'http://api.test';
  handler = () => ({ fail: { errMsg: 'request:fail timeout' } });
  const order = await orderService.submitOrder({ cart: cartWith('ebi'), deliveryType: 'delivery', address: ADDRESS });
  assert.equal(order.status, 'PENDING_PAY');
  assert.equal(order.totalAmount, 3800);
});

test('payOrder：启用后端时走服务端支付并合并状态', async () => {
  rules.API_CONFIG.baseUrl = 'http://api.test';
  handler = (opts) => {
    if (opts.url.endsWith('/pay')) {
      return {
        data: serverOrder({ status: 'PENDING_ACCEPT', payChannel: 'wechat', transactionId: 'MOCKAPI1', paidAt: TS + 1000 })
      };
    }
    return { data: serverOrder() };
  };
  await orderService.submitOrder({ cart: cartWith('ebi'), deliveryType: 'delivery', address: ADDRESS });
  const paid = await orderService.payOrder('SSAPI0001', { channel: 'wechat' });
  assert.equal(paid.status, 'PENDING_ACCEPT');
  assert.equal(paid.payChannel, 'wechat');
  assert.equal(paid.transactionId, 'MOCKAPI1');
});

test('refreshMenu：拉取 /api/menu 后以服务端库存与收藏为准', async () => {
  rules.API_CONFIG.baseUrl = 'http://api.test';
  handler = (opts) => {
    assert.match(opts.url, /\/api\/menu$/);
    return {
      data: {
        categories: [{ id: 'nigiri', name: '手握寿司' }],
        dishes: [
          {
            id: 'ebi',
            categoryId: 'nigiri',
            name: '鲜虾寿司',
            desc: '测试',
            image: '',
            icon: '🍣',
            tags: [],
            sales: 10,
            rating: 4.8,
            price: 3200,
            stock: 15,
            stockRemaining: 3,
            soldOut: false,
            onSale: true,
            favorite: true,
            unitPriceDefault: 3200,
            hasExtraPrice: false,
            needsSpecSelection: false,
            specGroups: []
          }
        ],
        favorites: ['ebi']
      }
    };
  };
  assert.equal(await menuService.refreshMenu(), true);
  const dish = menuService.getDish('ebi');
  assert.equal(dish.stockRemaining, 3);
  assert.equal(dish.soldOut, false);
  assert.equal(menuService.isFavorite('ebi'), true);
  assert.equal(menuService.getCategories()[0].id, 'nigiri');
});

test('listOrdersPage：客户端分页切片与筛选总数', () => {
  for (let i = 0; i < 12; i++) {
    orderService.createOrder({
      cart: cartWith('ebi'),
      deliveryType: 'delivery',
      address: ADDRESS,
      now: TS + i * 1000
    });
  }
  const p1 = orderService.listOrdersPage(TS + 20000, 'all', 1, 10);
  assert.equal(p1.total, 12);
  assert.equal(p1.list.length, 10);
  assert.equal(p1.hasMore, true);

  const p2 = orderService.listOrdersPage(TS + 20000, 'all', 2, 10);
  assert.equal(p2.list.length, 2);
  assert.equal(p2.hasMore, false);

  const done = orderService.listOrdersPage(TS + 20000, 'done', 1, 10);
  assert.equal(done.total, 0);
  assert.equal(done.list.length, 0);
});
