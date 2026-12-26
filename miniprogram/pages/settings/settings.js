const userService = require('../../services/user-service');
const ui = require('../../utils/ui');

Page({
  data: {
    loggedIn: false,
    nickname: '',
    version: '1.0.0'
  },

  onShow() {
    this.refresh();
  },

  refresh() {
    const user = userService.getUser();
    this.setData({ loggedIn: !!user, nickname: user ? user.nickname : '' });
  },

  onLoginTap() {
    wx.navigateTo({ url: '/pages/login/login' });
  },

  onLogout() {
    if (!this.data.loggedIn) {
      ui.toast('当前未登录');
      return;
    }
    ui.confirm('退出登录', '确定退出当前账号吗？', '退出').then((ok) => {
      if (!ok) return;
      userService.logout();
      ui.toast('已退出登录');
      this.refresh();
    });
  },

  onClearData() {
    ui.confirm('清除本地数据', '将清除本机的订单、购物车、收货地址、收藏、优惠券使用记录与登录状态，确定继续？', '清除').then((ok) => {
      if (!ok) return;
      try {
        if (typeof wx !== 'undefined' && wx.clearStorageSync) wx.clearStorageSync();
      } catch (e) {
        // 忽略清除异常
      }
      ui.toast('已清除本地数据');
      this.refresh();
    });
  },

  onPrivacy() {
    wx.showModal({
      title: '隐私说明',
      content: '当前为本地演示版本：购物车、订单、收货地址、收藏与登录昵称仅保存在本机微信小程序缓存中，不会上传服务器。',
      showCancel: false
    });
  },

  onAbout() {
    wx.showModal({
      title: '关于',
      content: '鮨 · 松本 寿司点单小程序 v' + this.data.version + '\n支持到店自取与外卖配送。',
      showCancel: false
    });
  }
});