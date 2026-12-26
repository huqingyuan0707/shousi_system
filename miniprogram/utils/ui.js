// 轻量 UI 辅助：toast / 确认弹窗 Promise / 金额展示
const { formatMoney } = require('./format');

function toast(title, icon) {
  if (typeof wx === 'undefined' || !wx.showToast) return;
  wx.showToast({ title: String(title || ''), icon: icon || 'none', duration: 2000 });
}

function confirm(title, content, confirmText) {
  return new Promise(function (resolve) {
    if (typeof wx === 'undefined' || !wx.showModal) {
      resolve(true);
      return;
    }
    wx.showModal({
      title: title || '提示',
      content: content || '',
      confirmText: confirmText || '确定',
      confirmColor: '#c93a2b',
      success: function (res) {
        resolve(!!res.confirm);
      },
      fail: function () {
        resolve(false);
      }
    });
  });
}

function yuan(fen) {
  return '¥' + formatMoney(fen);
}

module.exports = { toast, confirm, yuan };