const { test } = require('node:test');
const assert = require('node:assert/strict');

const payment = require('../miniprogram/services/payment');

test('pay（mock 模式）：返回成功结果与模拟流水号', async () => {
  const result = await payment.pay({ orderNo: 'SS0001', totalAmount: 4400 });
  assert.equal(result.success, true);
  assert.equal(result.channel, 'mock');
  assert.match(result.transactionId, /^MOCK\d+$/);
});