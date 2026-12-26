// 支付适配器：pay(order, options) -> Promise<{success, channel, transactionId, message?}>
// 当前仅实现 mock 模式（演示用）；接入真实微信支付时由后端统一下单并回调验签。
// options.simulateFail = true 用于演示「支付失败」异常流程（不扣款）。
const { PAY_CONFIG, PAY_CHANNELS } = require('../config/rules');

function pay(order, options) {
  const opts = options || {};
  const channel = opts.channel || 'wechat';
  const valid = PAY_CHANNELS.some(function (c) {
    return c.id === channel;
  });
  if (!valid) return Promise.reject(new Error('请选择支付方式'));

  if (PAY_CONFIG.mode === 'mock') {
    return new Promise(function (resolve) {
      setTimeout(function () {
        if (opts.simulateFail) {
          resolve({
            success: false,
            channel: channel,
            message: '支付失败：支付渠道繁忙，扣款未成功，请重试'
          });
          return;
        }
        resolve({
          success: true,
          channel: channel,
          transactionId: 'MOCK' + Date.now() + Math.floor(Math.random() * 1000)
        });
      }, PAY_CONFIG.mockDelayMs || 0);
    });
  }
  return Promise.reject(
    new Error('真实微信支付未接入：需后端统一下单并配置商户号（当前仅支持 mock 模式）')
  );
}

module.exports = { pay };