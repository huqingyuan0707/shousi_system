const userService = require('../../services/user-service');
const ui = require('../../utils/ui');

Page({
  data: {
    loggedIn: false,
    nickname: '',
    currentNickname: '',
    submitting: false
  },

  onShow() {
    const user = userService.getUser();
    this.setData({
      loggedIn: !!user,
      currentNickname: user ? user.nickname : '',
      nickname: user ? user.nickname : ''
    });
  },

  onNicknameInput(e) {
    this.setData({ nickname: String(e.detail.value || '').slice(0, 20) });
  },

  onLogin() {
    if (this.data.submitting) return;
    const nickname = this.data.nickname.trim();
    if (!nickname) {
      ui.toast('请输入昵称');
      return;
    }
    this.setData({ submitting: true });
    const user = userService.login(nickname);
    this.setData({ submitting: false, loggedIn: true, currentNickname: user.nickname });
    ui.toast('登录成功，欢迎回来', 'success');
    setTimeout(() => {
      wx.navigateBack({
        fail: () => wx.switchTab({ url: '/pages/menu/menu' })
      });
    }, 600);
  },

  onLogout() {
    ui.confirm('退出登录', '退出后需重新登录才能查看会员权益，确定退出吗？', '退出登录').then((ok) => {
      if (!ok) return;
      userService.logout();
      this.setData({ loggedIn: false, currentNickname: '', nickname: '' });
      ui.toast('已退出登录');
    });
  },

  onGoMenu() {
    wx.switchTab({ url: '/pages/menu/menu' });
  }
});
