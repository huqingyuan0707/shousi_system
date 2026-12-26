const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { resetStorage } = require('./helpers/mock-wx');
const cartUtil = require('../miniprogram/utils/cart');
const cartService = require('../miniprogram/services/cart-service');
const { DISHES } = require('../miniprogram/data/menu');
const getDishById = (id) => DISHES.find((d) => d.id === id);

beforeEach(() => resetStorage());

test('createCartItem：未传规格时按 defaultOptionId 补齐默认规格并计价', () => {
  const otoro = getDishById('otoro'); // 基础 3800，默认规格 p2(2 贯 +3800)，默认备注 less-wasabi
  const item = cartUtil.createCartItem(otoro, [], 1);
  assert.equal(item.key, 'otoro#portion:p2|note:less-wasabi');
  assert.equal(item.unitPrice, 7600);
  assert.equal(item.specText, '2 贯 / 少山葵');
  assert.equal(item.qty, 1);
  assert.equal(item.checked, true);
});

test('createCartItem：按所选规格计价并生成规格文本', () => {
  const otoro = getDishById('otoro');
  const item = cartUtil.createCartItem(
    otoro,
    [
      { groupId: 'portion', optionId: 'p3' },
      { groupId: 'note', optionId: 'no-soy' }
    ],
    2
  );
  assert.equal(item.key, 'otoro#portion:p3|note:no-soy');
  assert.equal(item.unitPrice, 3800 + 7600);
  assert.equal(item.specText, '3 贯 / 不要酱油');
  assert.equal(item.qty, 2);
});

test('createCartItem：无规格菜单项 key 即菜品 id', () => {
  const ebi = getDishById('ebi');
  const item = cartUtil.createCartItem(ebi, [], 1);
  assert.equal(item.key, 'ebi');
  assert.equal(item.unitPrice, 3200);
  assert.equal(item.specText, '默认规格');
  assert.equal(item.selections.length, 0);
});

test('createCartItem：不存在的规格选项抛错', () => {
  const otoro = getDishById('otoro');
  assert.throws(() => cartUtil.createCartItem(otoro, [{ groupId: 'portion', optionId: 'nope' }], 1), /规格选项不存在/);
});

test('createCartItem：数量限制在 1 ~ maxQtyPerItem', () => {
  const ebi = getDishById('ebi');
  assert.equal(cartUtil.createCartItem(ebi, [], 0).qty, 1);
  assert.equal(cartUtil.createCartItem(ebi, [], -5).qty, 1);
  assert.equal(cartUtil.createCartItem(ebi, [], 999).qty, 99);
});

test('addItem：同菜品同规格合并数量，不同规格拆分为两条', () => {
  const otoro = getDishById('otoro');
  const a = cartUtil.createCartItem(otoro, [{ groupId: 'portion', optionId: 'p1' }], 1);
  const b = cartUtil.createCartItem(otoro, [{ groupId: 'portion', optionId: 'p2' }], 1);
  let cart = cartUtil.addItem([], a);
  cart = cartUtil.addItem(cart, cartUtil.createCartItem(otoro, [{ groupId: 'portion', optionId: 'p1' }], 2));
  assert.equal(cart.length, 1);
  assert.equal(cart[0].qty, 3);

  cart = cartUtil.addItem(cart, b);
  assert.equal(cart.length, 2);
  assert.equal(cartUtil.countDish(cart, 'otoro'), 4);
});

test('addItem：合并后不超过单品数量上限', () => {
  const ebi = getDishById('ebi');
  let cart = cartUtil.addItem([], cartUtil.createCartItem(ebi, [], 95));
  cart = cartUtil.addItem(cart, cartUtil.createCartItem(ebi, [], 10));
  assert.equal(cart[0].qty, 99);
});

test('setQty / updateQty / removeItem / 统计', () => {
  const otoro = getDishById('otoro');
  const ebi = getDishById('ebi');
  let cart = [cartUtil.createCartItem(otoro, [], 1), cartUtil.createCartItem(ebi, [], 2)];
  assert.equal(cartUtil.countQty(cart), 3);

  cart = cartUtil.updateQty(cart, cart[0].key, 1);
  assert.equal(cart[0].qty, 2);

  cart = cartUtil.updateQty(cart, cart[0].key, -2); // 减到 0 移除
  assert.equal(cart.length, 1);
  assert.equal(cart[0].dishId, 'ebi');

  assert.equal(cartUtil.updateQty(cart, 'not-exist', 1).length, 1);
  assert.equal(cartUtil.removeItem(cart, 'ebi').length, 0);
  assert.equal(cartUtil.setQty(cart, 'ebi', 0).length, 0);
});

test('勾选：setChecked / setAllChecked / checkedItems / removeItems', () => {
  const otoro = getDishById('otoro');
  const ebi = getDishById('ebi');
  let cart = [cartUtil.createCartItem(otoro, [], 1), cartUtil.createCartItem(ebi, [], 1)];
  assert.equal(cartUtil.checkedItems(cart).length, 2);

  cart = cartUtil.setChecked(cart, cart[0].key, false);
  assert.equal(cartUtil.checkedItems(cart).length, 1);
  assert.equal(cartUtil.checkedItems(cart)[0].dishId, 'ebi');

  // 只对有效商品执行全选/全不选：未传入 key 的条目保持原勾选状态
  const validKeys = { [cart[1].key]: true };
  cart = cartUtil.setAllChecked(cart, true, validKeys);
  assert.equal(cartUtil.checkedItems(cart).length, 1); // cart[0] 仍为未勾选
  assert.equal(cartUtil.checkedItems(cart)[0].dishId, 'ebi');
  cart = cartUtil.setAllChecked(cart, false, validKeys);
  assert.equal(cartUtil.checkedItems(cart).length, 0);

  // 重新勾选第一条后按 key 批量删除
  cart = cartUtil.setChecked(cart, cart[0].key, true);
  assert.equal(cartUtil.checkedItems(cart).length, 1);
  cart = cartUtil.removeItems(cart, [cart[0].key]);
  assert.equal(cart.length, 1);
  assert.equal(cart[0].dishId, 'ebi');
});

test('cart-service：持久化增删改、勾选与清空', () => {
  const otoro = getDishById('otoro');
  cartService.addToCart(otoro, [], 1);
  cartService.addToCart(otoro, [], 2);
  let cart = cartService.loadCart();
  assert.equal(cart.length, 1);
  assert.equal(cart[0].qty, 3);

  cartService.updateQty(cart[0].key, -1);
  assert.equal(cartService.loadCart()[0].qty, 2);

  cartService.setQty(cart[0].key, 5);
  assert.equal(cartService.loadCart()[0].qty, 5);

  cartService.toggleChecked(cart[0].key, false);
  assert.equal(cartService.loadCart()[0].checked, false);
  cartService.toggleChecked(cart[0].key, true);
  assert.equal(cartService.loadCart()[0].checked, true);

  cartService.addToCart(getDishById('ebi'), [], 1);
  const cart2 = cartService.loadCart();
  assert.equal(cart2.length, 2);
  // 只移除已勾选的条目（下单后调用）
  cartService.toggleChecked(cart2[1].key, false);
  cartService.removeCheckedItems();
  let left = cartService.loadCart();
  assert.equal(left.length, 1);
  assert.equal(left[0].dishId, 'ebi');

  cartService.clearCart();
  assert.equal(cartService.loadCart().length, 0);
});