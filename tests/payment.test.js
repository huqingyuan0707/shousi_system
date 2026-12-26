const { test } = require('node:test');
const assert = require('node:assert/strict');

const payment = require('../miniprogram/services/payment');

test('pay（mock 模式）：默认微信支付，返回成功结果与模拟流水号', async () => {
  const result = await payment.pay({ orderNo: 'SS0001', totalAmount: 4400 });
  assert.equal(result.success, true);
  assert.equal(result.channel, 'wechat');
  assert.match(result.transactionId, /^MOCK\d+$/);
});

test('pay（mock 模式）：指定支付宝渠道', async () => {
  const result = await payment.pay({ orderNo: 'SS0001', totalAmount: 4400 }, { channel: 'alipay' });
  assert.equal(result.success, true);
  assert.equal(result.channel, 'alipay');
});

test('pay：simulateFail=true 模拟支付失败并返回失败原因', async () => {
  const result = await payment.pay({ orderNo: 'SS0001', totalAmount: 4400 }, { channel: 'wechat', simulateFail: true });
  assert.equal(result.success, false);
  assert.match(result.message, /支付失败/);
});

test('pay：不支持的支付方式被拒绝', async () => {
  await assert.rejects(() => payment.pay({}, { channel: 'cash' }), /请选择支付方式/);
});