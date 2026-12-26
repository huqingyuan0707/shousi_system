// 支付适配器：对上层只暴露 pay(order) -> Promise<{success, channel, transactionId, message?}>
// 当前仅实现 mock 模式（演示用）；接入真实微信支付时，需在后端完成统一下单，前端调用 wx.requestPayment，
// 并由后端支付回调验签后更新订单状态（见 README 待确认项）。
const { PAY_CONFIG } = require('../config/rules');

function pay(order) {
  if (PAY_CONFIG.mode === 'mock') {
    return new Promise(function (resolve) {
      setTimeout(function () {
        resolve({
          success: true,
          channel: 'mock',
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