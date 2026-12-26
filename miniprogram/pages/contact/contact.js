const storeService = require('../../services/store-service');
const { STORES } = require('../../config/rules');
const orderService = require('../../services/order-service');

Page({
  data: {
    store: null,
    orderNo: ''
  },

  onLoad(options) {
    const orderNo = (options && options.orderNo) || '';
    let store = storeService.getCurrentStore();
    if (orderNo) {
      const order = orderService.getOrder(orderNo);
      if (order && order.storeId) {
        store = STORES.find((s) => s.id === order.storeId) || store;
      }
    }
    this.setData({ store: store, orderNo: orderNo });
  },

  onCall() {
    const store = this.data.store;
    if (!store) return;
    wx.makePhoneCall({
      phoneNumber: store.phone,
      fail: () => {
        wx.showModal({
          title: '联系商家',
          content: store.fullName + ' 电话：' + store.phone + '\n营业时间：' + store.businessHours,
          showCancel: false
        });
      }
    });
  },

  onOnlineService() {
    const store = this.data.store || {};
    wx.showModal({
      title: '在线客服',
      content: '演示环境暂未接入在线客服，请拨打门店电话 ' + (store.phone || '') + ' 咨询。',
      showCancel: false
    });
  }
});
