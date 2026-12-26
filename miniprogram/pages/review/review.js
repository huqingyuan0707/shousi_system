const orderService = require('../../services/order-service');
const { formatMoney } = require('../../utils/format');
const ui = require('../../utils/ui');

function starList(n) {
  const arr = [];
  for (let i = 1; i <= 5; i++) arr.push({ value: i, on: i <= n });
  return arr;
}

Page({
  data: {
    loading: true,
    loadError: '',
    orderNo: '',
    order: null,
    eligible: false,
    ineligibleTip: '',
    rating: 0,
    ratingStars: starList(0),
    taste: 5,
    tasteStars: starList(5),
    packaging: 5,
    packagingStars: starList(5),
    service: 5,
    serviceStars: starList(5),
    serviceLabel: '服务评分',
    content: '',
    contentCount: 0,
    images: [],
    anonymous: false,
    submitting: false
  },

  onLoad(options) {
    this._orderNo = (options && options.orderNo) || '';
    this.setData({ orderNo: this._orderNo });
  },

  onShow() {
    if (!ui.requireLogin('/pages/review/review?orderNo=' + this._orderNo)) return;
    this.load();
  },

  async load() {
    this.setData({ loading: true, loadError: '' });
    try {
      const order = await orderService.getOrderRemote(this._orderNo);
      if (!order) {
        this.setData({ loading: false, loadError: '订单不存在或已失效', eligible: false });
        return;
      }
      let eligible = true;
      let tip = '';
      if (order.status !== 'COMPLETED') {
        eligible = false;
        tip = '订单完成后才能评价';
      } else if (order.reviewed) {
        eligible = false;
        tip = '该订单已评价';
      }
      const view = Object.assign({}, order, {
        totalAmountText: formatMoney(order.totalAmount),
        items: (order.items || []).map((it) =>
          Object.assign({}, it, { subtotalText: formatMoney(it.subtotal != null ? it.subtotal : it.unitPrice * it.qty) })
        )
      });
      this.setData({
        loading: false,
        order: view,
        eligible: eligible,
        ineligibleTip: tip,
        serviceLabel: order.deliveryType === 'pickup' ? '取餐服务评分' : '配送服务评分'
      });
    } catch (err) {
      this.setData({ loading: false, loadError: (err && err.message) || '加载失败，请重试' });
    }
  },

  onRatingTap(e) {
    const v = Number(e.currentTarget.dataset.value) || 0;
    this.setData({ rating: v, ratingStars: starList(v) });
  },

  onSubTap(e) {
    const { field, value } = e.currentTarget.dataset;
    const v = Number(value) || 0;
    const patch = {};
    patch[field] = v;
    patch[field + 'Stars'] = starList(v);
    this.setData(patch);
  },

  onContentInput(e) {
    const v = String(e.detail.value || '').slice(0, 300);
    this.setData({ content: v, contentCount: v.length });
  },

  onChooseImage() {
    const remain = 3 - this.data.images.length;
    if (remain <= 0) {
      ui.toast('最多上传 3 张图片');
      return;
    }
    wx.chooseMedia({
      count: remain,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      sizeType: ['compressed'],
      success: (res) => {
        const files = (res.tempFiles || []).map((f) => f.tempFilePath).filter(Boolean);
        this.setData({ images: this.data.images.concat(files).slice(0, 3) });
      }
    });
  },

  onRemoveImage(e) {
    const idx = Number(e.currentTarget.dataset.index);
    const next = this.data.images.slice();
    next.splice(idx, 1);
    this.setData({ images: next });
  },

  onAnonymousChange(e) {
    this.setData({ anonymous: !!e.detail.value });
  },

  async onSubmit() {
    if (this.data.submitting) return;
    if (!this.data.eligible) {
      ui.toast(this.data.ineligibleTip || '当前订单暂不可评价');
      return;
    }
    if (!this.data.rating) {
      ui.toast('请选择总体评分');
      return;
    }
    this.setData({ submitting: true });
    try {
      await orderService.reviewOrderRemote(this._orderNo, {
        rating: this.data.rating,
        taste: this.data.taste,
        packaging: this.data.packaging,
        service: this.data.service,
        content: this.data.content,
        images: this.data.images,
        anonymous: this.data.anonymous
      });
    } catch (err) {
      this.setData({ submitting: false });
      ui.toast((err && err.message) || '提交失败，请重试');
      return;
    }
    this.setData({ submitting: false });
    ui.toast('评价成功，感谢您的反馈', 'success');
    setTimeout(() => {
      wx.navigateBack();
    }, 600);
  },

  onBack() {
    wx.navigateBack();
  },

  onRetry() {
    this.load();
  }
});