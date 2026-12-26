const userService = require('../../services/user-service');
const couponService = require('../../services/coupon-service');
const menuService = require('../../services/menu-service');
const orderService = require('../../services/order-service');
const storeService = require('../../services/store-service');
const ui = require('../../utils/ui');

Page({
  data: {
    loggedIn: false,
    nickname: '点击登录',
    avatar: '🍣',
    memberLevel: '未登录',
    points: 0,
    couponCount: 0,
    favoriteCount: 0,
    orderCounts: { pending: 0, awaiting: 0, delivering: 0, done: 0 }
  },

  onShow() {
    this.refresh();
    menuService.refreshMenu().then((ok) => {
      if (ok) this.refresh();
    });
    couponService.refreshCoupons().then((ok) => {
      if (ok) this.refresh();
    });
  },

  refresh() {
    const user = userService.getUser();
    const profile = userService.DEFAULT_PROFILE;
    const orders = orderService.listOrders();
    this.setData({
      loggedIn: !!user,
      nickname: user ? user.nickname : '点击登录',
      avatar: profile.avatar,
      memberLevel: user ? profile.memberLevel : '登录后享会员权益',
      points: user ? profile.points : 0,
      couponCount: couponService.listCoupons('available').length,
      favoriteCount: menuService.getFavorites().length,
      orderCounts: {
        pending: orders.filter((o) => o.status === 'PENDING_PAY').length,
        awaiting: orders.filter((o) => ['PENDING_ACCEPT', 'MAKING', 'WAITING_PICKUP', 'PAID'].indexOf(o.status) >= 0).length,
        delivering: orders.filter((o) => o.status === 'DELIVERING').length,
        done: orders.filter((o) => o.status === 'COMPLETED').length
      }
    });
  },

  onUserTap() {
    if (!this.data.loggedIn) {
      wx.navigateTo({ url: '/pages/login/login' });
      return;
    }
    wx.navigateTo({ url: '/pages/settings/settings' });
  },

  onGoOrders(e) {
    const filter = (e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.filter) || 'all';
    const app = getApp();
    if (app && app.globalData) app.globalData.pendingOrderFilter = filter;
    wx.switchTab({ url: '/pages/orders/orders' });
  },

  onPoints() {
    if (!this.data.loggedIn) {
      ui.toast('登录后可查看积分');
      return;
    }
    wx.showModal({
      title: '我的积分',
      content: '当前积分 ' + this.data.points + '\n完成订单、评价可获得积分，积分可在后续版本兑换商品。',
      showCancel: false
    });
  },

  onGoAddress() {
    wx.navigateTo({ url: '/pages/address/address' });
  },

  onGoCoupons() {
    wx.navigateTo({ url: '/pages/coupons/coupons' });
  },

  onGoFavorites() {
    wx.navigateTo({ url: '/pages/favorites/favorites' });
  },

  onContact() {
    const store = storeService.getCurrentStore();
    wx.makePhoneCall({
      phoneNumber: store.phone,
      fail: () => {
        wx.showModal({ title: '联系商家', content: store.fullName + ' 电话：' + store.phone + '\n地址：' + store.address, showCancel: false });
      }
    });
  },

  onHelp() {
    wx.navigateTo({ url: '/pages/help/help' });
  },

  onSettings() {
    wx.navigateTo({ url: '/pages/settings/settings' });
  },

  onLoginTap() {
    wx.navigateTo({ url: '/pages/login/login' });
  }
});