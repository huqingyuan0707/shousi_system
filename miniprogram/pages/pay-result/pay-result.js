const orderService = require('../../services/order-service');
const { statusText } = require('../../config/rules');
const { formatMoney, formatTime, formatCountdown } = require('../../utils/format');
const ui = require('../../utils/ui');

Page({
  data: {
    loading: true,
    loadError: '',
    state: 'success', // success | fail | pending | timeout | cancelled
    icon: '✓',
    title: '支付成功',
    desc: '',
    failMsg: '',
    orderNo: '',
    totalText: '0.00',
    createdText: '',
    slotLabel: '预计取餐时间',
    slotValue: '',
    etaText: '',
    orderStatusText: '',
    deliveryType: 'pickup',
    pickupCode: '',
    repaying: false
  },

  onLoad(options) {
    const o = options || {};
    this._orderNo = o.orderNo || '';
    this._queryStatus = o.status || '';
    this._failMsg = o.msg ? decodeURIComponent(o.msg) : '';
    this.setData({ orderNo: this._orderNo });
  },

  onShow() {
    this.load();
  },

  async load() {
    if (!this._orderNo) {
      this.setData({ loading: false, loadError: '缺少订单编号' });
      return;
    }
    try {
      const order = await orderService.getOrderRemote(this._orderNo);
      if (!order) {
        this.setData({ loading: false, loadError: '订单不存在或已失效' });
        return;
      }
      this.applyOrder(order);
      this.setData({ loading: false, loadError: '' });
    } catch (err) {
      this.setData({ loading: false, loadError: (err && err.message) || '加载失败，请重试' });
    }
  },

  applyOrder(order) {
    let state = 'success';
    let desc = '';
    let failMsg = '';
    if (order.status === 'CANCELLED') {
      state = 'cancelled';
      desc = order.cancelReason ? '取消原因：' + order.cancelReason : '订单已取消';
      if (order.refundStatus === 'refunded') desc += '，款项已原路退回';
    } else if (order.status === 'CLOSED') {
      state = 'timeout';
      desc = '订单超过支付时限已自动关闭，库存与优惠券已退回';
    } else if (order.status === 'PENDING_PAY') {
      if (this._queryStatus === 'fail' || this._failMsg) {
        state = 'fail';
        failMsg = this._failMsg || '支付失败：支付渠道繁忙，扣款未成功，请重试';
        desc = '订单已为您保留，请在 ' + formatTime(order.payDeadline) + ' 前完成支付';
      } else {
        state = 'pending';
        desc = '支付结果待确认，请稍后查看订单状态';
      }
    } else {
      state = 'success';
      desc = order.deliveryType === 'pickup' ? '商家已收到订单，请按取餐时间到店取餐' : '商家已收到订单，正在为您准备';
    }

    const map = {
      success: { icon: '✓', title: '支付成功' },
      fail: { icon: '!', title: '支付失败' },
      pending: { icon: '…', title: '支付结果待确认' },
      timeout: { icon: '⏱', title: '支付超时' },
      cancelled: { icon: '×', title: '订单已取消' }
    };
    const meta = map[state];
    const isPickup = order.deliveryType === 'pickup';
    let slotValue = '';
    if (state === 'success') {
      slotValue = isPickup ? order.pickupTime || '尽快取餐' : order.deliveryTime || '尽快送达';
    }

    this.setData({
      state: state,
      icon: meta.icon,
      title: meta.title,
      desc: desc,
      failMsg: failMsg,
      totalText: formatMoney(order.totalAmount),
      createdText: formatTime(order.createdAt),
      slotLabel: isPickup ? '预计取餐时间' : '预计送达时间',
      slotValue: slotValue,
      etaText: formatTime(order.estimatedAt),
      orderStatusText: statusText(order),
      deliveryType: order.deliveryType,
      pickupCode: isPickup && state === 'success' ? order.pickupCode || '' : '',
      orderNo: order.orderNo
    });
  },

  onPayAgain() {
    if (this.data.repaying) return;
    const order = orderService.getOrder(this._orderNo);
    if (!order) {
      ui.toast('订单不存在');
      return;
    }
    this.setData({ repaying: true });
    orderService
      .payOrder(this._orderNo, { channel: order.payChannel || 'wechat' })
      .then(() => {
        this._queryStatus = 'success';
        this._failMsg = '';
        this.setData({ repaying: false });
        ui.toast('支付成功', 'success');
        this.load();
      })
      .catch((err) => {
        this._failMsg = (err && err.message) || '支付失败，请重试';
        this.setData({ repaying: false });
        ui.toast(this._failMsg);
        this.load();
      });
  },

  onViewOrder() {
    wx.redirectTo({ url: '/pages/order-detail/order-detail?orderNo=' + this._orderNo });
  },

  onGoHome() {
    wx.switchTab({ url: '/pages/menu/menu' });
  },

  onRetryLoad() {
    this.setData({ loading: true });
    this.load();
  }
});