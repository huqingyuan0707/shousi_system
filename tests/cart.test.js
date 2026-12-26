const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { resetStorage } = require('./helpers/mock-wx');
const cartUtil = require('../miniprogram/utils/cart');
const cartService = require('../miniprogram/services/cart-service');
const { getDishById } = require('../miniprogram/utils/pricing');

beforeEach(() => resetStorage());

test('createCartItem：补齐默认规格并按规格计价', () => {
  const salmon = getDishById('salmon-sashimi'); // 三文鱼刺身，默认 5 片 / 少山葵，5800
  const item = cartUtil.createCartItem(salmon, [], 1);
  assert.equal(item.key, 'salmon-sashimi#portion:p5|note:less-wasabi');
  assert.equal(item.unitPrice, 5800);
  assert.equal(item.specText, '5 片 / 少山葵');
  assert.equal(item.qty, 1);
});

test('createCartItem：按所选规格计价并生成规格文本', () => {
  const salmon = getDishById('salmon-sashimi');
  const item = cartUtil.createCartItem(
    salmon,
    [
      { groupId: 'portion', optionId: 'p8' },
      { groupId: 'note', optionId: 'no-soy' }
    ],
    2
  );
  assert.equal(item.key, 'salmon-sashimi#portion:p8|note:no-soy');
  assert.equal(item.unitPrice, 7600);
  assert.equal(item.specText, '8 片 / 不要酱油');
  assert.equal(item.qty, 2);
});

test('createCartItem：无规格菜单项 key 即菜品 id', () => {
  const ebi = getDishById('ebi'); // 鲜虾寿司，无规格组，3200
  const item = cartUtil.createCartItem(ebi, [], 1);
  assert.equal(item.key, 'ebi');
  assert.equal(item.specText, '默认规格');
});

test('createCartItem：不存在的规格选项抛错', () => {
  const salmon = getDishById('salmon-sashimi');
  assert.throws(
    () => cartUtil.createCartItem(salmon, [{ groupId: 'portion', optionId: 'nope' }], 1),
    /规格选项不存在/
  );
});

test('createCartItem：数量限制在 1 ~ maxQtyPerItem', () => {
  const ebi = getDishById('ebi');
  assert.equal(cartUtil.createCartItem(ebi, [], 0).qty, 1);
  assert.equal(cartUtil.createCartItem(ebi, [], -5).qty, 1);
  assert.equal(cartUtil.createCartItem(ebi, [], 999).qty, 99);
});

test('addItem：同菜品同规格合并数量，不同规格拆分为两条', () => {
  const salmon = getDishById('salmon-sashimi');
  const a = cartUtil.createCartItem(salmon, [], 1);
  const b = cartUtil.createCartItem(salmon, [{ groupId: 'portion', optionId: 'p8' }], 1);
  let cart = cartUtil.addItem([], a);
  cart = cartUtil.addItem(cart, cartUtil.createCartItem(salmon, [], 2));
  assert.equal(cart.length, 1);
  assert.equal(cart[0].qty, 3);

  cart = cartUtil.addItem(cart, b);
  assert.equal(cart.length, 2);
  assert.equal(cartUtil.countDish(cart, 'salmon-sashimi'), 4);
});

test('addItem：合并后不超过单品数量上限', () => {
  const ebi = getDishById('ebi');
  let cart = cartUtil.addItem([], cartUtil.createCartItem(ebi, [], 95));
  cart = cartUtil.addItem(cart, cartUtil.createCartItem(ebi, [], 10));
  assert.equal(cart[0].qty, 99);
});

test('setQty / updateQty / removeItem / 统计', () => {
  const salmon = getDishById('salmon-sashimi');
  const ebi = getDishById('ebi');
  let cart = [
    cartUtil.createCartItem(salmon, [], 1),
    cartUtil.createCartItem(ebi, [], 2)
  ];
  assert.equal(cartUtil.countQty(cart), 3);

  cart = cartUtil.updateQty(cart, cart[0].key, 1);
  assert.equal(cart[0].qty, 2);

  cart = cartUtil.updateQty(cart, cart[0].key, -2);
  assert.equal(cart.length, 1);
  assert.equal(cart[0].dishId, 'ebi');

  assert.equal(cartUtil.updateQty(cart, 'not-exist', 1).length, 1);
  assert.equal(cartUtil.removeItem(cart, 'ebi').length, 0);
  assert.equal(cartUtil.setQty(cart, 'ebi', 0).length, 0);
});

test('cart-service：持久化增删改与清空', () => {
  const salmon = getDishById('salmon-sashimi');
  cartService.addToCart(salmon, [], 1);
  cartService.addToCart(salmon, [], 2);
  let cart = cartService.loadCart();
  assert.equal(cart.length, 1);
  assert.equal(cart[0].qty, 3);

  cartService.updateQty(cart[0].key, -1);
  assert.equal(cartService.loadCart()[0].qty, 2);

  cartService.setQty(cart[0].key, 5);
  assert.equal(cartService.loadCart()[0].qty, 5);

  cartService.removeItem(cart[0].key);
  assert.equal(cartService.loadCart().length, 0);

  cartService.addToCart(salmon, [], 1);
  cartService.clearCart();
  assert.equal(cartService.loadCart().length, 0);
});
