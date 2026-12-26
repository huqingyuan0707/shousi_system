const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { resetStorage } = require('./helpers/mock-wx');
const cartUtil = require('../miniprogram/utils/cart');
const cartService = require('../miniprogram/services/cart-service');
const { getDishById } = require('../miniprogram/data/menu');

beforeEach(() => resetStorage());

test('createCartItem：补齐默认规格并按规格计价', () => {
  const s1 = getDishById('s1');
  const item = cartUtil.createCartItem(s1, [], 1);
  assert.equal(item.key, 's1#portion:std|wasabi:normal');
  assert.equal(item.unitPrice, 2800);
  assert.equal(item.specText, '标准 2 贯 / 标配山葵');
  assert.equal(item.qty, 1);
});

test('createCartItem：按所选规格计价并生成规格文本', () => {
  const s1 = getDishById('s1');
  const item = cartUtil.createCartItem(
    s1,
    [
      { groupId: 'portion', optionId: 'plus' },
      { groupId: 'wasabi', optionId: 'none' }
    ],
    2
  );
  assert.equal(item.key, 's1#portion:plus|wasabi:none');
  assert.equal(item.unitPrice, 3700);
  assert.equal(item.specText, '加量 3 贯 / 不要山葵');
  assert.equal(item.qty, 2);
});

test('createCartItem：无规格菜单项 key 即菜品 id', () => {
  const s3 = getDishById('s3');
  const item = cartUtil.createCartItem(s3, [], 1);
  assert.equal(item.key, 's3');
  assert.equal(item.specText, '默认规格');
});

test('createCartItem：不存在的规格选项抛错', () => {
  const s1 = getDishById('s1');
  assert.throws(
    () => cartUtil.createCartItem(s1, [{ groupId: 'portion', optionId: 'nope' }], 1),
    /规格选项不存在/
  );
});

test('createCartItem：数量限制在 1 ~ maxQtyPerItem', () => {
  const s3 = getDishById('s3');
  assert.equal(cartUtil.createCartItem(s3, [], 0).qty, 1);
  assert.equal(cartUtil.createCartItem(s3, [], -5).qty, 1);
  assert.equal(cartUtil.createCartItem(s3, [], 999).qty, 99);
});

test('addItem：同菜品同规格合并数量，不同规格拆分为两条', () => {
  const s1 = getDishById('s1');
  const a = cartUtil.createCartItem(s1, [], 1);
  const b = cartUtil.createCartItem(s1, [{ groupId: 'portion', optionId: 'plus' }], 1);
  let cart = cartUtil.addItem([], a);
  cart = cartUtil.addItem(cart, cartUtil.createCartItem(s1, [], 2));
  assert.equal(cart.length, 1);
  assert.equal(cart[0].qty, 3);

  cart = cartUtil.addItem(cart, b);
  assert.equal(cart.length, 2);
  assert.equal(cartUtil.countDish(cart, 's1'), 4);
});

test('addItem：合并后不超过单品数量上限', () => {
  const s3 = getDishById('s3');
  let cart = cartUtil.addItem([], cartUtil.createCartItem(s3, [], 95));
  cart = cartUtil.addItem(cart, cartUtil.createCartItem(s3, [], 10));
  assert.equal(cart[0].qty, 99);
});

test('setQty / updateQty / removeItem / 统计', () => {
  const s1 = getDishById('s1');
  const s3 = getDishById('s3');
  let cart = [
    cartUtil.createCartItem(s1, [], 1),
    cartUtil.createCartItem(s3, [], 2)
  ];
  assert.equal(cartUtil.countQty(cart), 3);

  cart = cartUtil.updateQty(cart, cart[0].key, 1);
  assert.equal(cart[0].qty, 2);

  cart = cartUtil.updateQty(cart, cart[0].key, -2);
  assert.equal(cart.length, 1);
  assert.equal(cart[0].dishId, 's3');

  assert.equal(cartUtil.updateQty(cart, 'not-exist', 1).length, 1);
  assert.equal(cartUtil.removeItem(cart, 's3').length, 0);
  assert.equal(cartUtil.setQty(cart, 's3', 0).length, 0);
});

test('cart-service：持久化增删改与清空', () => {
  const s1 = getDishById('s1');
  cartService.addToCart(s1, [], 1);
  cartService.addToCart(s1, [], 2);
  let cart = cartService.loadCart();
  assert.equal(cart.length, 1);
  assert.equal(cart[0].qty, 3);

  cartService.updateQty(cart[0].key, -1);
  assert.equal(cartService.loadCart()[0].qty, 2);

  cartService.setQty(cart[0].key, 5);
  assert.equal(cartService.loadCart()[0].qty, 5);

  cartService.removeItem(cart[0].key);
  assert.equal(cartService.loadCart().length, 0);

  cartService.addToCart(s1, [], 1);
  cartService.clearCart();
  assert.equal(cartService.loadCart().length, 0);
});