// 个人中心页：头像 / 昵称 / 会员等级 / 设置入口，优惠券 · 积分 · 收藏三列，分组功能列表
import { api } from '../api.js';
import { state } from '../store.js';
import { appEl, esc, toast, showModal, navbar, tabbar } from '../ui.js';
import { contactMerchant } from './shared.js';

export async function render() {
  let profile;
  try {
    profile = await api.getProfile();
  } catch (err) {
    appEl.innerHTML =
      navbar('我的') +
      '<div class="empty"><div class="empty-icon" data-icon="refresh"></div><div class="empty-text">' +
      esc(err.message || '加载失败') +
      '</div><button class="empty-btn" data-action="reload">重新加载</button></div>' +
      tabbar('profile');
    return;
  }
  state.profile = profile;
  const user = state.user;
  const loggedIn = !!user;
  const stats = profile.stats || {};
  const coupons = profile.couponCounts || {};
  // 未登录态与小程序一致：点击登录 / 登录后享会员权益 / 积分为 0
  const nickname = loggedIn ? (user.nickname || profile.nickname || '食客') : '点击登录';
  const level = loggedIn ? profile.memberLevel || '黄金会员' : '登录后享会员权益';
  const avatarText = loggedIn ? String(nickname).slice(0, 1) : '食';

  const headHtml =
    '<div class="avatar" aria-hidden="true">' + esc(avatarText) + '</div>' +
    '<div class="profile-info">' +
    '<div class="profile-name">' + esc(nickname) + '</div>' +
    '<div class="member-tag">' + esc(level) + '</div>' +
    '</div>' +
    '<a class="head-setting" href="#/settings" aria-label="设置"><span data-icon="settings"></span></a>';

  const cells = [
    { icon: 'receipt', name: '我的订单', href: '#/orders', extra: (stats.orderCount || 0) + ' 笔' },
    { icon: 'location', name: '收货地址', href: '#/address' },
    { icon: 'ticket', name: '优惠券', href: '#/coupons', extra: (coupons.available || 0) + ' 张可用' },
    { icon: 'heart', name: '收藏商品', href: '#/favorites', extra: (stats.favoriteCount || 0) + ' 件' },
  ]
    .map(function (c) {
      return (
        '<a class="cell" href="' + c.href + '">' +
        '<span class="cell-icon" data-icon="' + c.icon + '"></span>' +
        '<span class="cell-name">' + esc(c.name) + '</span>' +
        (c.extra ? '<span class="cell-extra">' + esc(c.extra) + '</span>' : '') +
        '<span class="arrow" data-icon="chevron-right"></span>' +
        '</a>'
      );
    })
    .join('');

  const serviceCells = [
    { icon: 'chat', name: '联系商家', action: 'profile-contact' },
    { icon: 'help', name: '帮助与客服', href: '#/help' },
    { icon: 'settings', name: '设置', href: '#/settings' },
  ]
    .map(function (c) {
      const inner =
        '<span class="cell-icon" data-icon="' + c.icon + '"></span>' +
        '<span class="cell-name">' + esc(c.name) + '</span>' +
        '<span class="arrow" data-icon="chevron-right"></span>';
      return c.href
        ? '<a class="cell" href="' + c.href + '">' + inner + '</a>'
        : '<button class="cell" data-action="' + c.action + '">' + inner + '</button>';
    })
    .join('');

  appEl.innerHTML =
    navbar('我的') +
    '<main class="page profile-page">' +
    (loggedIn
      ? '<div class="profile-head">' + headHtml + '</div>'
      : '<a class="profile-head" href="#/login?redirect=profile">' + headHtml + '</a>') +
    '<div class="asset-card">' +
    '<a class="asset-item" href="#/coupons"><b>' + (coupons.available || 0) + '</b><span>优惠券</span></a>' +
    '<button class="asset-item" data-action="profile-points"><b>' + (loggedIn ? profile.points || 0 : 0) + '</b><span>积分</span></button>' +
    '<a class="asset-item" href="#/favorites"><b>' + (stats.favoriteCount || 0) + '</b><span>收藏</span></a>' +
    '</div>' +
    '<div class="sheet-card cells">' + cells + '</div>' +
    '<div class="sheet-card cells">' + serviceCells + '</div>' +
    '</main>' +
    tabbar('profile');
}

export const actions = {
  'profile-points': function () {
    if (!state.user) {
      toast('登录后可查看积分');
      return;
    }
    showModal({
      title: '我的积分',
      content: '当前积分 ' + ((state.profile && state.profile.points) || 0) + '\n完成订单、评价可获得积分，积分可在后续版本兑换商品。',
      confirmText: '我知道了',
      hideCancel: true,
    });
  },
  'profile-contact': function () {
    contactMerchant(null);
  },
};