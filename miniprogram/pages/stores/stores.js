const storeService = require('../../services/store-service');
const ui = require('../../utils/ui');

Page({
  data: {
    stores: [],
    currentStoreId: '',
    deliveryType: 'delivery'
  },

  onShow() {
    this.refresh();
  },

  refresh() {
    const current = storeService.getCurrentStore();
    this.setData({
      stores: storeService.getStores().map((s) =>
        Object.assign({}, s, {
          current: s.id === current.id,
          deliveryTag: s.supportsDelivery ? '支持外卖配送' : '仅支持到店自取',
          deliveryTagClass: s.supportsDelivery ? 'tag-green' : 'tag-gold'
        })
      ),
      currentStoreId: current.id,
      deliveryType: storeService.getDeliveryType()
    });
  },

  onSelectStore(e) {
    const id = e.currentTarget.dataset.id;
    if (!id || id === this.data.currentStoreId) return;
    let store;
    try {
      store = storeService.setCurrentStore(id);
    } catch (err) {
      ui.toast((err && err.message) || '切换门店失败');
      return;
    }
    // 当前为外卖配送、所选门店不支持配送时，自动切换为到店自取
    if (storeService.getDeliveryType() === 'delivery' && !store.supportsDelivery) {
      storeService.setDeliveryType('pickup');
      ui.toast('「' + store.branch + '」仅支持自取，已切换为到店自取');
    } else {
      ui.toast('已切换到「' + store.branch + '」', 'success');
    }
    this.refresh();
    setTimeout(() => {
      wx.navigateBack({
        fail: () => wx.switchTab({ url: '/pages/menu/menu' })
      });
    }, 500);
  },

  onCall(e) {
    const phone = e.currentTarget.dataset.phone;
    if (!phone) return;
    wx.makePhoneCall({
      phoneNumber: phone,
      fail: () => ui.toast('门店电话：' + phone)
    });
  }
});
