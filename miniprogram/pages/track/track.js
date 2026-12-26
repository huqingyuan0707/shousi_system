const orderService = require('../../services/order-service');
const { statusText } = require('../../config/rules');
const { formatTime } = require('../../utils/format');
const ui = require('../../utils/ui');

Page({
  data: {
    loading: true,
    loadError: '',
    orderNo: '',
    statusText: '',
    addressName: '',
    addressPhone: '',
    addressDetail: '',
    deliveryTime: '',
    steps: [],
    pickupOnly: false
  },

  onLoad(options) {
    this._orderNo = (options && options.orderNo) || '';
    this.setData({ orderNo: this._orderNo });
    if (!ui.requireLogin('/pages/track/track?orderNo=' + this._orderNo)) return;
  },

  onShow() {
    if (!this._orderNo) return;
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
      if (order.deliveryType === 'pickup') {
        this.setData({ loading: false, loadError: '', pickupOnly: true, statusText: statusText(order) });
        return;
      }
      const points = [
        { label: '已下单', at: order.createdAt },
        { label: '已支付', at: order.paidAt },
        { label: '商家已接单', at: order.acceptedAt },
        { label: '骑手配送中', at: order.deliveringAt },
        { label: '预计送达', at: order.estimatedAt, isEta: true },
        { label: '已确认收货', at: order.completedAt }
      ];
      const addr = order.address || {};
      this.setData({
        loading: false,
        loadError: '',
        pickupOnly: false,
        statusText: statusText(order),
        addressName: addr.name || '',
        addressPhone: addr.phone || '',
        addressDetail: addr.detail || '',
        deliveryTime: order.deliveryTime || '',
        steps: points.map((p) => ({
          label: p.label,
          timeText: p.at ? formatTime(p.at) : p.isEta ? '' : '等待中',
          done: !!p.at && !p.isEta,
          eta: !!p.isEta
        }))
      });
    } catch (err) {
      this.setData({ loading: false, loadError: (err && err.message) || '加载失败，请重试' });
    }
  },

  onRetry() {
    this.setData({ loading: true });
    this.load();
  }
});
