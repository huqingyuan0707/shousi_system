const userService = require('../../services/user-service');
const ui = require('../../utils/ui');

Page({
  data: {
    nickname: '',
    loggedIn: false,
    currentNickname: ''
  },

  onShow() {
    const user = userService.getUser();
    this.setData({ loggedIn: !!user, currentNickname: user ? user.nickname : '' });
  },

  onInput(e) {
    this.setData({ nickname: String(e.detail.value || '').slice(0, 20) });
  },

  onLogin() {
    // 消费登录回跳标记：登录成功后经 navigateBack 返回来源页（结算页等）
    const app = getApp();
    if (app && app.globalData) app.globalData.loginRedirect = null;
    const user = userService.login(this.data.nickname);
    ui.toast('登录成功', 'success');
    this._justLoggedIn = true;
    this.setData({ loggedIn: true, currentNickname: user.nickname });
    setTimeout(() => {
      wx.navigateBack({
        fail: () => {
          wx.switchTab({ url: '/pages/menu/menu' });
        }
      });
    }, 500);
  },

  onLogout() {
    ui.confirm('退出登录', '确定退出当前账号吗？', '退出').then((ok) => {
      if (!ok) return;
      userService.logout();
      ui.toast('已退出登录');
      this.setData({ loggedIn: false, currentNickname: '', nickname: '' });
    });
  },

  onSkip() {
    wx.navigateBack({
      fail: () => {
        wx.switchTab({ url: '/pages/menu/menu' });
      }
    });
  }
});