// 个人中心页：头像昵称会员等级、优惠券/积分/收藏数量、我的订单入口、常用功能入口
import { api } from '../api.js';
import { state } from '../store.js';
import { appEl, esc, toast, navbar, tabbar } from '../ui.js';
import { contactMerchant } from './shared.js';

export async function render() {
  setTimeout(function () {}, 0);
  let profile;
  try {
    profile = await api.getProfile();
  } catch (err) {
    appEl.innerHTML = navbar('我的') +
      '<div class="empty"><div class="empty-icon">📡</div><div class="empty-text">' + esc(err.message || '加载失败') + '</div>' +
      '<button class="empty-btn" data-action="reload">重新加载</button></div>' + tabbar('profile');
    return;
  }
  state.profile = profile;
  const user = state.user;
  const stats = profile.stats || {};
  const coupons = profile.couponCounts || {};

  const headHtml = user
    ? '<div class="avatar">' + esc(user.avatar || profile.avatar) + '</div>' +
      '<div class="profile-info"><div class="profile-name">' + esc(user.nickname || profile.nickname) + '</div>' +
      '<div class="member-tag">' + esc(profile.memberLevel) + '</div></div>'
    : '<div class="avatar">' + esc(profile.avatar) + '</div>' +
      '<div class="profile-info"><button class="login-link" data-action="go-hash" data-target="#/login?redirect=/profile">点击登录</button>' +
      '<div class="member-tag">登录后可同步会员权益</div></div>';

  const quickOrder = [
    { icon: '💰', name: '待付款', filter: 'pending', count: stats.pendingCount || 0 },
    { icon: '🍱', name: '待取餐', filter: 'awaiting' },
    { icon: '🛵', name: '配送中', filter: 'delivering' },
    { icon: '✅', name: '已完成', filter: 'done' },
  ]
    .map(function (q) {
      return (
        '<a class="quick-item" href="#/orders?filter=' + q.filter + '"><span class="quick-icon">' + q.icon + '</span>' +
        '<span>' + esc(q.name) + '</span>' + (q.count > 0 ? '<i class="quick-badge">' + q.count + '</i>' : '') + '</a>'
      );
    })
    .join('');

  const cells = [
    { icon: '📍', name: '收货地址', href: '#/address' },
    { icon: '🎟️', name: '优惠券', href: '#/coupons', extra: (coupons.available || 0) + ' 张可用' },
    { icon: '⭐', name: '收藏商品', href: '#/favorites', extra: (stats.favoriteCount || 0) + ' 件' },
    { icon: '💬', name: '联系商家', action: 'profile-contact' },
    { icon: '❓', name: '帮助与客服', href: '#/help' },
    { icon: '⚙️', name: '设置', href: '#/settings' },
  ]
    .map(function (c) {
      const inner =
        '<span class="cell-icon">' + c.icon + '</span><span class="cell-name">' + esc(c.name) + '</span>' +
        (c.extra ? '<span class="cell-extra">' + esc(c.extra) + '</span>' : '') + '<span class="arrow">›</span>';
      return c.href
        ? '<a class="cell" href="' + c.href + '">' + inner + '</a>'
        : '<button class="cell" data-action="' + c.action + '">' + inner + '</button>';
    })
    .join('');

  appEl.innerHTML =
    navbar('我的') +
    '<main class="page profile-page">' +
    '<div class="profile-head">' + headHtml + '</div>' +
    '<div class="asset-card">' +
    '<a class="asset-item" href="#/coupons"><b>' + (coupons.available || 0) + '</b><span>优惠券</span></a>' +
    '<div class="asset-item"><b>' + (profile.points || 0) + '</b><span>积分</span></div>' +
    '<a class="asset-item" href="#/favorites"><b>' + (stats.favoriteCount || 0) + '</b><span>收藏</span></a>' +
    '</div>' +
    '<div class="sheet-card order-card">' +
    '<div class="card-head"><span class="card-title">我的订单</span><a class="card-more" href="#/orders">查看全部 ›</a></div>' +
    '<div class="quick-orders">' + quickOrder + '</div>' +
    '</div>' +
    '<div class="sheet-card cells">' + cells + '</div>' +
    '<div class="profile-foot">共 ' + (stats.orderCount || 0) + ' 笔订单 · 已优惠无需等待</div>' +
    '</main>' +
    tabbar('profile');
}

export const actions = {
  'profile-contact': function () {
    contactMerchant(null);
  },
};