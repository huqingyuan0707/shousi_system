const { test } = require('node:test');
const assert = require('node:assert/strict');

const pricing = require('../miniprogram/utils/pricing');
const { getDishById } = require('../miniprogram/utils/pricing');

test('calcUnitPrice：无规格菜品取基础价', () => {
  const dish = getDishById('ebi'); // 鲜虾寿司 3200
  assert.equal(pricing.calcUnitPrice(dish, []), 3200);
});

test('calcUnitPrice：未传规格时取各组默认选项，无 defaultOptionId 时取第一个', () => {
  const salmon = getDishById('salmon-sashimi'); // 三文鱼刺身 5800（portion 无 defaultOptionId → p5）
  assert.equal(pricing.calcUnitPrice(salmon, []), 5800);
  const otoro = getDishById('otoro'); // 大腹默认 p2（+3800），基础价 3800 → 7600
  assert.equal(pricing.calcUnitPrice(otoro, []), 7600);
});

test('calcUnitPrice：加价规格累加到基础价', () => {
  const salmon = getDishById('salmon-sashimi');
  const price = pricing.calcUnitPrice(salmon, [
    { groupId: 'portion', optionId: 'p8' },
    { groupId: 'note', optionId: 'no-soy' }
  ]);
  assert.equal(price, 5800 + 1800);
});

test('calcUnitPrice：不存在的规格选项抛错', () => {
  const salmon = getDishById('salmon-sashimi');
  assert.throws(
    () => pricing.calcUnitPrice(salmon, [{ groupId: 'portion', optionId: 'not-exist' }]),
    /规格选项不存在/
  );
});

test('needsSpecSelection / hasExtraPrice', () => {
  const salmon = getDishById('salmon-sashimi');
  const ebi = getDishById('ebi');
  assert.equal(pricing.needsSpecSelection(salmon), true);
  assert.equal(pricing.needsSpecSelection(ebi), false);
  assert.equal(pricing.hasExtraPrice(salmon), true);
  assert.equal(pricing.hasExtraPrice(ebi), false);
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
