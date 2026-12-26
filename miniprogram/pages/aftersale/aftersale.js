const orderService = require('../../services/order-service');
const { formatMoney, formatTime } = require('../../utils/format');
const ui = require('../../utils/ui');

const TYPES = ['仅退款', '退货退款', '换货补发'];
const INELIGIBLE = ['PENDING_PAY', 'CANCELLED', 'CLOSED'];

Page({
  data: {
    loading: true,
    loadError: '',
    orderNo: '',
    order: null,
    types: TYPES,
    typeIndex: 0,
    reason: '',
    reasonCount: 0,
    submitting: false,
    existing: null,
    ineligibleTip: ''
  },

  onLoad(options) {
    this._orderNo = (options && options.orderNo) || '';
    this.setData({ orderNo: this._orderNo });
  },

  onShow() {
    this.load();
  },

  load() {
    this.setData({ loading: true, loadError: '' });
    try {
      const order = orderService.getOrder(this._orderNo);
      if (!order) {
        this.setData({ loading: false, loadError: '订单不存在或已失效' });
        return;
      }
      const view = Object.assign({}, order, {
        totalAmountText: formatMoney(order.totalAmount),
        items: (order.items || []).map((it) =>
          Object.assign({}, it, { subtotalText: formatMoney(it.subtotal != null ? it.subtotal : it.unitPrice * it.qty) })
        )
      });
      let existing = null;
      let tip = '';
      if (order.afterSale) {
        existing = Object.assign({}, order.afterSale, {
          appliedText: formatTime(order.afterSale.appliedAt),
          statusText:
            order.afterSale.status === 'pending'
              ? '商家审核中，请勿重复申请'
              : order.afterSale.status === 'approved'
                ? '售后已通过'
                : '售后已拒绝'
        });
      } else if (INELIGIBLE.indexOf(order.status) >= 0) {
        tip = '当前订单状态不支持申请售后';
      }
      this.setData({ loading: false, order: view, existing: existing, ineligibleTip: tip });
    } catch (err) {
      this.setData({ loading: false, loadError: (err && err.message) || '加载失败，请重试' });
    }
  },

  onTypeTap(e) {
    const idx = Number(e.currentTarget.dataset.index);
    if (isNaN(idx) || idx < 0 || idx >= TYPES.length) return;
    this.setData({ typeIndex: idx });
  },

  onReasonInput(e) {
    const v = String(e.detail.value || '').slice(0, 200);
    this.setData({ reason: v, reasonCount: v.length });
  },

  onSubmit() {
    if (this.data.submitting) return;
    if (this.data.existing) {
      ui.toast('售后审核中，请勿重复申请');
      return;
    }
    if (this.data.ineligibleTip) {
      ui.toast(this.data.ineligibleTip);
      return;
    }
    const reason = this.data.reason.trim();
    if (!reason) {
      ui.toast('请填写售后原因');
      return;
    }
    this.setData({ submitting: true });
    try {
      orderService.applyAfterSale(this._orderNo, { type: TYPES[this.data.typeIndex], reason: reason });
    } catch (err) {
      this.setData({ submitting: false });
      ui.toast((err && err.message) || '申请失败，请重试');
      return;
    }
    this.setData({ submitting: false });
    ui.toast('售后申请已提交，等待商家审核', 'success');
    setTimeout(() => {
      wx.navigateBack({
        fail: () => wx.redirectTo({ url: '/pages/order-detail/order-detail?orderNo=' + this._orderNo })
      });
    }, 600);
  },

  onRetry() {
    this.load();
  }
});
