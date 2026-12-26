const { test } = require('node:test');
const assert = require('node:assert/strict');

const pricing = require('../miniprogram/utils/pricing');
const { getDishById } = require('../miniprogram/data/menu');

test('calcUnitPrice：无规格菜品取基础价', () => {
  const dish = getDishById('s3'); // 鹅肝握寿司 3800
  assert.equal(pricing.calcUnitPrice(dish, []), 3800);
});

test('calcUnitPrice：未传规格时取各组第一个选项', () => {
  const s1 = getDishById('s1'); // 三文鱼厚切寿司 2800
  assert.equal(pricing.calcUnitPrice(s1, []), 2800);
  const a1 = getDishById('a1'); // 三文鱼刺身 5800
  assert.equal(pricing.calcUnitPrice(a1, []), 5800);
});

test('calcUnitPrice：加价规格累加到基础价', () => {
  const s1 = getDishById('s1');
  const price = pricing.calcUnitPrice(s1, [
    { groupId: 'portion', optionId: 'plus' },
    { groupId: 'wasabi', optionId: 'none' }
  ]);
  assert.equal(price, 2800 + 900);
});

test('calcUnitPrice：不存在的规格选项抛错', () => {
  const s1 = getDishById('s1');
  assert.throws(
    () => pricing.calcUnitPrice(s1, [{ groupId: 'portion', optionId: 'not-exist' }]),
    /规格选项不存在/
  );
});

test('needsSpecSelection / hasExtraPrice', () => {
  const s1 = getDishById('s1');
  const s3 = getDishById('s3');
  assert.equal(pricing.needsSpecSelection(s1), true);
  assert.equal(pricing.needsSpecSelection(s3), false);
  assert.equal(pricing.hasExtraPrice(s1), true);
  assert.equal(pricing.hasExtraPrice(s3), false);
});

test('calcOrderAmounts：空购物车不可结算', () => {
  const a = pricing.calcOrderAmounts([], 'delivery');
  assert.equal(a.count, 0);
  assert.equal(a.goodsAmount, 0);
  assert.equal(a.deliveryFee, 0);
  assert.equal(a.totalAmount, 0);
  assert.equal(a.canCheckout, false);
  assert.equal(a.minOrderShortfall, 0);
});

test('calcOrderAmounts：外卖未达起送价给出差额且含配送费', () => {
  const a = pricing.calcOrderAmounts([{ unitPrice: 1800, qty: 1 }], 'delivery');
  assert.equal(a.goodsAmount, 1800);
  assert.equal(a.deliveryFee, 600);
  assert.equal(a.packingFee, 0);
  assert.equal(a.totalAmount, 2400);
  assert.equal(a.minOrderShortfall, 1200);
  assert.equal(a.canCheckout, false);
});

test('calcOrderAmounts：外卖达到起送价未满免配送门槛收取配送费', () => {
  const a = pricing.calcOrderAmounts([{ unitPrice: 3800, qty: 1 }], 'delivery');
  assert.equal(a.goodsAmount, 3800);
  assert.equal(a.deliveryFee, 600);
  assert.equal(a.totalAmount, 4400);
  assert.equal(a.minOrderShortfall, 0);
  assert.equal(a.freeDelivery, false);
  assert.equal(a.canCheckout, true);
});

test('calcOrderAmounts：商品小计达到免配送门槛免配送费', () => {
  const a = pricing.calcOrderAmounts([{ unitPrice: 6800, qty: 1 }], 'delivery');
  assert.equal(a.deliveryFee, 0);
  assert.equal(a.freeDelivery, true);
  assert.equal(a.totalAmount, 6800);
  assert.equal(a.canCheckout, true);
});

test('calcOrderAmounts：到店自取不校验起送价且免配送费', () => {
  const a = pricing.calcOrderAmounts([{ unitPrice: 1800, qty: 1 }], 'pickup');
  assert.equal(a.isDelivery, false);
  assert.equal(a.deliveryFee, 0);
  assert.equal(a.minOrderShortfall, 0);
  assert.equal(a.totalAmount, 1800);
  assert.equal(a.canCheckout, true);
});