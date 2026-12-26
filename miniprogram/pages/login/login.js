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
    const app = getApp();
    const redirect = app && app.globalData ? app.globalData.loginRedirect : '';
    if (app && app.globalData) app.globalData.loginRedirect = null;
    Promise.resolve(userService.login(this.data.nickname)).then((user) => {
      ui.toast('登录成功', 'success');
      this._justLoggedIn = true;
      this.setData({ loggedIn: true, currentNickname: user.nickname });
      setTimeout(() => {
        if (redirect) {
          if (redirect.indexOf('/pages/menu/menu') === 0 || redirect.indexOf('/pages/orders/orders') === 0 || redirect.indexOf('/pages/profile/profile') === 0) {
            wx.switchTab({ url: redirect.split('?')[0] });
            return;
          }
          wx.redirectTo({
            url: redirect,
            fail: () => {
              wx.navigateBack({
                fail: () => wx.switchTab({ url: '/pages/menu/menu' })
              });
            }
          });
          return;
        }
        wx.navigateBack({
          fail: () => {
            wx.switchTab({ url: '/pages/menu/menu' });
          }
        });
      }, 500);
    }).catch((err) => {
      ui.toast((err && err.message) || '登录失败');
    });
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