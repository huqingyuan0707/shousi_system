const userService = require('../../services/user-service');
const cartService = require('../../services/cart-service');
const ui = require('../../utils/ui');

Page({
  data: {
    loggedIn: false,
    nickname: ''
  },

  onShow() {
    const user = userService.getUser();
    this.setData({ loggedIn: !!user, nickname: user ? user.nickname : '' });
  },

  onNicknameInput(e) {
    this.setData({ nickname: String(e.detail.value || '').slice(0, 20) });
  },

  onSaveNickname() {
    if (!this.data.loggedIn) {
      ui.toast('请先登录');
      return;
    }
    const nickname = this.data.nickname.trim();
    if (!nickname) {
      ui.toast('昵称不能为空');
      return;
    }
    userService.login(nickname);
    ui.toast('昵称已保存', 'success');
  },

  onGoLogin() {
    wx.navigateTo({ url: '/pages/login/login' });
  },

  onGoAddress() {
    wx.navigateTo({ url: '/pages/address/address' });
  },

  onClearCart() {
    ui.confirm('清空购物车', '确定清空购物车中的全部商品吗？', '清空').then((ok) => {
      if (!ok) return;
      cartService.clearCart();
      ui.toast('购物车已清空', 'success');
    });
  },

  onAbout() {
    wx.showModal({
      title: '关于鮨 · 松本',
      content: '版本 2.0.0\n当日鲜鱼，按份现做\n点餐 · 自取 · 外卖配送',
      showCancel: false
    });
  },

  onLogout() {
    ui.confirm('退出登录', '退出后需重新登录，确定退出吗？', '退出登录').then((ok) => {
      if (!ok) return;
      userService.logout();
      this.setData({ loggedIn: false, nickname: '' });
      ui.toast('已退出登录');
    });
  }
});
