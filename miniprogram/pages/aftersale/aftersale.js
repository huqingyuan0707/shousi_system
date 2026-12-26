const orderService = require('../../services/order-service');
const { statusText } = require('../../config/rules');
const { formatMoney, formatTime } = require('../../utils/format');
const ui = require('../../utils/ui');

const TYPES = ['仅退款', '退货退款', '补发餐品'];

Page({
  data: {
    loading: true,
    loadError: '',
    orderNo: '',
    order: null,
    eligible: false,
    ineligibleTip: '',
    afterSale: null,
    types: TYPES,
    saleType: '仅退款',
    reason: '',
    reasonCount: 0,
    submitting: false
  },

  onLoad(options) {
    this._orderNo = (options && options.orderNo) || '';
    this.setData({ orderNo: this._orderNo });
  },

  onShow() {
    if (!ui.requireLogin('/pages/aftersale/aftersale?orderNo=' + this._orderNo)) return;
    this.load();
  },

  async load() {
    this.setData({ loading: true, loadError: '' });
    try {
      const order = await orderService.getOrderRemote(this._orderNo);
      if (!order) {
        this.setData({ loading: false, loadError: '订单不存在或已失效' });
        return;
      }
      let eligible = true;
      let tip = '';
      if (order.status !== 'COMPLETED') {
        eligible = false;
        tip = '订单完成后才能申请售后';
      } else if (order.afterSale) {
        eligible = false;
        tip = order.afterSale.status === 'pending' ? '售后审核中，请勿重复申请' : '该订单已申请过售后';
      }
      const view = Object.assign({}, order, {
        totalAmountText: formatMoney(order.totalAmount),
        statusText: statusText(order),
        createdText: formatTime(order.createdAt)
      });
      let afterSale = null;
      if (order.afterSale) {
        afterSale = Object.assign({}, order.afterSale, {
          appliedText: formatTime(order.afterSale.appliedAt),
          statusText: order.afterSale.status === 'pending' ? '商家审核中' : order.afterSale.status === 'approved' ? '已通过' : '已拒绝'
        });
      }
      this.setData({
        loading: false,
        order: view,
        eligible: eligible,
        ineligibleTip: tip,
        afterSale: afterSale
      });
    } catch (err) {
      this.setData({ loading: false, loadError: (err && err.message) || '加载失败，请重试' });
    }
  },

  onTypeTap(e) {
    const t = e.currentTarget.dataset.type;
    if (t) this.setData({ saleType: t });
  },

  onReasonInput(e) {
    const v = String(e.detail.value || '').slice(0, 200);
    this.setData({ reason: v, reasonCount: v.length });
  },

  async onSubmit() {
    if (this.data.submitting) return;
    if (!this.data.eligible) {
      ui.toast(this.data.ineligibleTip || '订单完成后才能申请售后');
      return;
    }
    const reason = String(this.data.reason || '').trim();
    if (!reason) {
      ui.toast('请填写售后原因');
      return;
    }
    this.setData({ submitting: true });
    try {
      await orderService.applyAfterSaleRemote(this._orderNo, { type: this.data.saleType, reason: reason });
    } catch (err) {
      this.setData({ submitting: false });
      ui.toast((err && err.message) || '提交失败，请重试');
      this.load();
      return;
    }
    this.setData({ submitting: false });
    ui.toast('售后申请已提交，商家审核中', 'success');
    setTimeout(() => {
      wx.navigateBack({
        fail: () => {
          wx.redirectTo({ url: '/pages/order-detail/order-detail?orderNo=' + this._orderNo });
        }
      });
    }, 600);
  },

  onRetry() {
    this.load();
  },

  onViewOrder() {
    wx.redirectTo({ url: '/pages/order-detail/order-detail?orderNo=' + this._orderNo });
  }
});