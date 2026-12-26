const { test } = require('node:test');
const assert = require('node:assert/strict');

const { STORES, parseBusinessHours, isOpenNow, genTimeSlots } = require('../miniprogram/config/rules');

const GUOMAO = STORES[0]; // 10:30 - 21:30

function at(minutes) {
  // 2026-01-01 的指定时刻（本地时间）
  const d = new Date(2026, 0, 1, 0, 0, 0);
  d.setMinutes(minutes);
  return d;
}

test('parseBusinessHours：解析门店营业时间文案', () => {
  assert.deepEqual(parseBusinessHours(GUOMAO), { openMin: 630, closeMin: 1290 });
  assert.equal(parseBusinessHours(null), null);
  assert.equal(parseBusinessHours({ businessHours: '全天营业' }), null);
  assert.equal(parseBusinessHours({ businessHours: '21:30 - 10:30' }), null);
});

test('isOpenNow：营业区间内为真，区间外（[开, 关)）为假', () => {
  assert.equal(isOpenNow(GUOMAO, at(11 * 60)), true);
  assert.equal(isOpenNow(GUOMAO, at(10 * 60 + 30)), true); // 恰开门
  assert.equal(isOpenNow(GUOMAO, at(10 * 60 + 29)), false);
  assert.equal(isOpenNow(GUOMAO, at(21 * 60 + 29)), true);
  assert.equal(isOpenNow(GUOMAO, at(21 * 60 + 30)), false); // 恰打烊
  assert.equal(isOpenNow(GUOMAO, at(9 * 60)), false);
  // 配置不合法时不拦截下单
  assert.equal(isOpenNow({ businessHours: '全天营业' }, at(3 * 60)), true);
  assert.equal(isOpenNow(null, at(3 * 60)), true);
});

test('genTimeSlots：尽快项在首位，过时时段不出现', () => {
  const slots = genTimeSlots(GUOMAO, 'pickup', at(11 * 60 + 7));
  assert.equal(slots[0], '尽快取餐（约 20 分钟）');
  // 11:07 + 30 分钟制备 → 取整到 12:00 起
  assert.equal(slots[1], '12:00');
  assert.ok(!slots.includes('11:30'));
  // 不超过打烊前 30 分钟
  assert.equal(slots[slots.length - 1], '21:00');
});

test('genTimeSlots：配送时段为区间格式，制备时间更长', () => {
  const slots = genTimeSlots(GUOMAO, 'delivery', at(11 * 60 + 7));
  assert.equal(slots[0], '尽快送达（约 40 分钟）');
  assert.equal(slots[1], '12:30-13:00'); // 11:07 + 60 分钟 → 12:30
  assert.equal(slots[slots.length - 1], '21:00-21:30');
});

test('genTimeSlots：临近打烊仅保留尽快项；未开门时从开门时刻起排', () => {
  assert.deepEqual(genTimeSlots(GUOMAO, 'pickup', at(21 * 60 + 20)), ['尽快取餐（约 20 分钟）']);
  const morning = genTimeSlots(GUOMAO, 'pickup', at(8 * 60));
  assert.equal(morning[1], '10:30');
});
