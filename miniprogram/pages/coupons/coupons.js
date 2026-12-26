const couponService = require('../../services/coupon-service');
const ui = require('../../utils/ui');
const storage = require('../../services/storage');
const { formatMoney, formatTime } = require('../../utils/format');

const COUPON_KEY = 'shousi:cartCoupon:v1';

const TABS = [
  { id: 'available', name: '可使用' },
  { id: 'used', name: '已使用' },
  { id: 'expired', name: '已过期' }
];

Page({
  data: {
    tabs: TABS,
    activeTab: 'available',
    counts: { available: 0, used: 0, expired: 0 },
    list: []
  },

  onShow() {
    if (!ui.requireLogin('/pages/coupons/coupons')) return;
    this.refresh();
    couponService.refreshCoupons().then((ok) => {
      if (ok) this.refresh();
    });
  },

  refresh() {
    const counts = couponService.summary();
    const list = couponService
      .listCoupons(this.data.activeTab)
      .map((c) => ({
        id: c.id,
        title: c.title,
        amountText: formatMoney(c.amount).replace(/\.00$/, ''),
        thresholdText: '满 ' + formatMoney(c.threshold).replace(/\.00$/, '') + ' 元可用',
        validUntil: c.validUntil,
        scope: c.scope,
        scopeCategoryId: c.scopeCategoryId,
        state: c.state,
        stateText: c.state === 'available' ? '可使用' : c.state === 'used' ? '已使用' : '已过期',
        usedText: c.usedAt ? formatTime(c.usedAt) + ' 使用于订单 ' + c.orderNo : ''
      }));
    this.setData({ counts: counts, list: list });
  },

  onTabTap(e) {
    const id = e.currentTarget.dataset.id;
    if (!id || id === this.data.activeTab) return;
    this.setData({ activeTab: id }, () => this.refresh());
  },

  onUse(e) {
    const id = e.currentTarget.dataset.id;
    const coupon = couponService.getCoupon(id);
    if (!coupon) return;
    if (coupon.state === 'used') {
      wx.showToast({ title: '该优惠券已使用', icon: 'none' });
      return;
    }
    if (coupon.state === 'expired') {
      wx.showToast({ title: '该优惠券已过期', icon: 'none' });
      return;
    }
    // 预选该券：购物车 / 确认订单页会校验可用性后自动选中
    storage.set(COUPON_KEY, id);
    wx.showToast({ title: '已选中该优惠券，去点餐吧', icon: 'success' });
    wx.switchTab({ url: '/pages/menu/menu' });
  },

  onGoMenu() {
    wx.switchTab({ url: '/pages/menu/menu' });
  }
});