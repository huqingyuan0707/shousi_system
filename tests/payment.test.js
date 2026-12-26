const { test } = require('node:test');
const assert = require('node:assert/strict');

const payment = require('../miniprogram/services/payment');

test('pay（mock 模式）：默认微信支付渠道，返回成功结果与模拟流水号', async () => {
  const result = await payment.pay({ orderNo: 'SS0001', totalAmount: 4400 });
  assert.equal(result.success, true);
  assert.equal(result.channel, 'wechat');
  assert.match(result.transactionId, /^MOCK\d+$/);
});

test('pay（mock 模式）：指定支付宝渠道', async () => {
  const result = await payment.pay({ orderNo: 'SS0002', totalAmount: 4400 }, { channel: 'alipay' });
  assert.equal(result.success, true);
  assert.equal(result.channel, 'alipay');
});

test('pay（mock 模式）：simulateFail 返回失败结果', async () => {
  const result = await payment.pay({ orderNo: 'SS0003', totalAmount: 4400 }, { simulateFail: true });
  assert.equal(result.success, false);
  assert.match(result.message, /支付失败/);
});
