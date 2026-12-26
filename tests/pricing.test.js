const { test } = require('node:test');
const assert = require('node:assert/strict');

const pricing = require('../miniprogram/utils/pricing');
const { DISHES, COUPONS } = require('../miniprogram/data/menu');
const getDishById = (id) => DISHES.find((d) => d.id === id);
const couponServiceUtil = require('../miniprogram/services/coupon-service');

test('calcUnitPrice：无规格菜品取基础价', () => {
  const dish = getDishById('ebi'); // 甜虾手握寿司 3200，无规格组
  assert.equal(pricing.calcUnitPrice(dish, []), 3200);
});

test('calcUnitPrice：未传规格时取各组默认选项（defaultOptionId）', () => {
  const otoro = getDishById('otoro'); // 基础 3800，默认 p2 加价 3800
  assert.equal(pricing.calcUnitPrice(otoro, []), 7600);
  // 显式选择规格时以用户选择为准
  assert.equal(pricing.calcUnitPrice(otoro, [{ groupId: 'portion', optionId: 'p1' }]), 3800);
});

test('calcUnitPrice：加价规格累加到基础价', () => {
  const otoro = getDishById('otoro');
  const price = pricing.calcUnitPrice(otoro, [
    { groupId: 'portion', optionId: 'p3' },
    { groupId: 'note', optionId: 'no-soy' }
  ]);
  assert.equal(price, 3800 + 7600);
});

test('calcUnitPrice：不存在的规格选项抛错', () => {
  const otoro = getDishById('otoro');
  assert.throws(() => pricing.calcUnitPrice(otoro, [{ groupId: 'portion', optionId: 'not-exist' }]), /规格选项不存在/);
});

test('needsSpecSelection / hasExtraPrice', () => {
  const otoro = getDishById('otoro');
  const ebi = getDishById('ebi');
  assert.equal(pricing.needsSpecSelection(otoro), true);
  assert.equal(pricing.needsSpecSelection(ebi), false);
  assert.equal(pricing.hasExtraPrice(otoro), true);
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
  const a = pricing.calcOrderAmounts([{ dishId: 'miso', unitPrice: 1200, qty: 1 }], 'delivery');
  assert.equal(a.goodsAmount, 1200);
  assert.equal(a.deliveryFee, 600);
  assert.equal(a.totalAmount, 1800);
  assert.equal(a.minOrderShortfall, 1800);
  assert.equal(a.canCheckout, false);
});

test('calcOrderAmounts：外卖达到起送价未满免配送门槛收取配送费', () => {
  const a = pricing.calcOrderAmounts([{ dishId: 'ebi', unitPrice: 3200, qty: 1 }], 'delivery');
  assert.equal(a.goodsAmount, 3200);
  assert.equal(a.deliveryFee, 600);
  assert.equal(a.totalAmount, 3800);
  assert.equal(a.minOrderShortfall, 0);
  assert.equal(a.freeDelivery, false);
  assert.equal(a.canCheckout, true);
});

test('calcOrderAmounts：商品小计达到免配送门槛免配送费', () => {
  const a = pricing.calcOrderAmounts([{ dishId: 'sashimi-platter', unitPrice: 6800, qty: 1 }], 'delivery');
  assert.equal(a.deliveryFee, 0);
  assert.equal(a.freeDelivery, true);
  assert.equal(a.totalAmount, 6800);
  assert.equal(a.canCheckout, true);
});

test('calcOrderAmounts：到店自取不校验起送价且免配送费', () => {
  const a = pricing.calcOrderAmounts([{ dishId: 'miso', unitPrice: 1200, qty: 1 }], 'pickup');
  assert.equal(a.isDelivery, false);
  assert.equal(a.deliveryFee, 0);
  assert.equal(a.minOrderShortfall, 0);
  assert.equal(a.totalAmount, 1200);
  assert.equal(a.canCheckout, true);
});

test('couponEligibility：全场券按商品总额判断门槛', () => {
  const c128 = COUPONS.find((c) => c.id === 'c128'); // 满 128 减 12，全场
  const cart = [{ dishId: 'otoro', unitPrice: 7600, qty: 1 }, { dishId: 'salmon-nigiri', unitPrice: 2800, qty: 1 }]; // 104 元
  const el = pricing.couponEligibility(c128, cart);
  assert.equal(el.usable, false);
  assert.match(el.reason, /还差 ¥24 可用/);

  const cart2 = [{ dishId: 'otoro', unitPrice: 7600, qty: 2 }]; // 152 元
  assert.equal(pricing.couponEligibility(c128, cart2).usable, true);
});

test('couponEligibility：分类限定券只累计适用分类金额并说明原因', () => {
  const c68 = COUPONS.find((c) => c.id === 'c68'); // 满 68 减 6，仅手握寿司
  // 只有主厨推荐商品 → 仅限「手握寿司」商品使用
  const el1 = pricing.couponEligibility(c68, [{ dishId: 'otoro', unitPrice: 7600, qty: 1 }]);
  assert.equal(el1.usable, false);
  assert.match(el1.reason, /仅限「手握寿司」商品使用/);

  // 手握寿司三文鱼 2800 × 2 = 5600，未达 6800 → 还差 12 元
  const el2 = pricing.couponEligibility(c68, [{ dishId: 'salmon-nigiri', unitPrice: 2800, qty: 2 }]);
  assert.equal(el2.usable, false);
  assert.match(el2.reason, /还差 ¥12 可用/);

  // 2800 × 3 = 8400 → 可用，抵扣 6 元
  const cart3 = [{ dishId: 'salmon-nigiri', unitPrice: 2800, qty: 3 }];
  assert.equal(pricing.couponEligibility(c68, cart3).usable, true);
  const amounts = pricing.calcOrderAmounts(cart3, 'pickup', c68);
  assert.equal(amounts.couponApplicableAmount, 8400);
  assert.equal(amounts.couponDiscount, 600);
  assert.equal(amounts.totalAmount, 8400 - 600);
});

test('couponEligibility：分类券只抵扣适用分类金额，不适用商品不参与门槛累计', () => {
  const c68 = COUPONS.find((c) => c.id === 'c68');
  // 手握寿司 5600 + 刺身 6200 = 11800：全场够 6800，但手握寿司仅 5600 → 不可用
  const cart = [{ dishId: 'salmon-nigiri', unitPrice: 2800, qty: 2 }, { dishId: 'tuna-sashimi', unitPrice: 6200, qty: 1 }];
  const el = pricing.couponEligibility(c68, cart);
  assert.equal(el.usable, false);
  assert.match(el.reason, /还差 ¥12 可用/);
});

test('couponEligibility：已过期/已使用券不可用并说明原因', () => {
  const c100 = Object.assign({}, COUPONS.find((c) => c.id === 'c100'), { state: 'expired' });
  const c128 = Object.assign({}, COUPONS.find((c) => c.id === 'c128'), { state: 'used' });
  const cart = [{ dishId: 'otoro', unitPrice: 7600, qty: 2 }];
  assert.equal(pricing.couponEligibility(c100, cart).reason, '已过期');
  assert.equal(pricing.couponEligibility(c128, cart).reason, '已使用');
});

test('coupon-service：静态券列表状态（可用/过期）与门槛文案', () => {
  const list = couponServiceUtil.listCoupons('available');
  assert.deepEqual(list.map((c) => c.id).sort(), ['c128', 'c68']);
  assert.equal(list[0].thresholdText.indexOf('满 ') === 0, true);
  const expired = couponServiceUtil.listCoupons('expired');
  assert.deepEqual(expired.map((c) => c.id), ['c100']);
});