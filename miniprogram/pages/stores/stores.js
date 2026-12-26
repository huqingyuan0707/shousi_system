const storeService = require('../../services/store-service');
const { STORES } = require('../../config/rules');
const ui = require('../../utils/ui');

Page({
  data: {
    stores: [],
    deliveryType: 'delivery'
  },

  onShow() {
    this.refresh();
  },

  refresh() {
    const current = storeService.getCurrentStore();
    const deliveryType = storeService.getDeliveryType();
    const stores = STORES.map((s) => ({
      id: s.id,
      fullName: s.fullName,
      branch: s.branch,
      slogan: s.slogan,
      address: s.address,
      phone: s.phone,
      businessHours: s.businessHours,
      supportsDelivery: s.supportsDelivery,
      deliveryText: s.supportsDelivery ? '支持外卖配送与到店自取' : '仅支持到店自取，暂不支持配送',
      estimateText: '自取约 ' + s.pickupEstimateMinutes + ' 分钟' + (s.supportsDelivery ? ' · 配送约 ' + s.deliveryEstimateMinutes + ' 分钟' : ''),
      current: s.id === current.id
    }));
    this.setData({ stores: stores, deliveryType: deliveryType });
  },

  onSelect(e) {
    const id = e.currentTarget.dataset.id;
    const target = STORES.find((s) => s.id === id);
    if (!target) return;
    try {
      storeService.setCurrentStore(id);
    } catch (err) {
      ui.toast((err && err.message) || '切换失败');
      return;
    }
    const deliveryType = storeService.getDeliveryType();
    if (deliveryType === 'delivery' && !target.supportsDelivery) {
      // 新门店不支持配送：自动切换为到店自取
      storeService.setDeliveryType('pickup');
      ui.toast('已切换至' + target.branch + '，该店仅支持到店自取');
    } else {
      ui.toast('已切换至' + target.branch, 'success');
    }
    this.refresh();
    setTimeout(() => {
      wx.navigateBack({
        fail: () => {
          wx.switchTab({ url: '/pages/menu/menu' });
        }
      });
    }, 500);
  },

  onCall(e) {
    const phone = e.currentTarget.dataset.phone;
    if (!phone) return;
    wx.makePhoneCall({
      phoneNumber: phone,
      fail: () => {
        ui.toast('门店电话：' + phone);
      }
    });
  }
});