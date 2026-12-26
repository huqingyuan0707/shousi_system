// 设置页：清除购物车、清除本地缓存、退出登录、关于
import { state, setUser } from '../store.js';
import * as cartLib from '../cart.js';
import { appEl, esc, toast, showModal, navbar } from '../ui.js';

export function render() {
  const user = state.user;
  appEl.innerHTML =
    navbar('设置', '#/profile') +
    '<main class="page settings-page">' +
    '<div class="sheet-card cells">' +
    '<button class="cell" data-action="settings-clear-cart"><span class="cell-icon" data-icon="cart"></span><span class="cell-name">清空购物车</span><span class="arrow">›</span></button>' +
    '<button class="cell" data-action="settings-clear-cache"><span class="cell-icon" data-icon="trash"></span><span class="cell-name">清除本地缓存</span><span class="arrow">›</span></button>' +
    (user
      ? '<button class="cell" data-action="settings-logout"><span class="cell-icon" data-icon="logout"></span><span class="cell-name">退出登录</span><span class="arrow">›</span></button>'
      : '') +
    '<button class="cell" data-action="settings-about"><span class="cell-icon" data-icon="info"></span><span class="cell-name">关于</span><span class="arrow">›</span></button>' +
    '</div>' +
    '<div class="settings-tip">当前为本地演示版本：购物车、登录态与当前门店保存在本机浏览器，订单 / 地址 / 优惠券由本地后端保存。</div>' +
    '</main>';
}

export const actions = {
  'settings-clear-cart': async function () {
    const ok = await showModal({ title: '清空购物车', content: '确定要清空本地购物车吗？', confirmText: '清空' });
    if (!ok) return;
    cartLib.clearCart();
    state.cart = [];
    toast('购物车已清空');
  },
  'settings-clear-cache': async function () {
    const ok = await showModal({ title: '清除本地缓存', content: '将清除本机的购物车、登录态与门店选择，不影响已提交的订单。确定继续吗？', confirmText: '清除' });
    if (!ok) return;
    try {
      ['shousi:web:cart:v3', 'shousi:web:user', 'shousi:web:store'].forEach(function (k) {
        localStorage.removeItem(k);
      });
    } catch (e) {
      // 忽略
    }
    state.cart = [];
    setUser(null);
    toast('本地缓存已清除');
    render();
  },
  'settings-logout': async function () {
    const ok = await showModal({ title: '退出登录', content: '确定要退出当前账号吗？', confirmText: '退出' });
    if (!ok) return;
    setUser(null);
    toast('已退出登录');
    render();
  },
  'settings-about': function () {
    showModal({
      title: '关于',
      content: '鮨 · 松本 寿司点单（Web 演示版）v2.0.0\n支持到店自取与外卖配送、优惠券、评价与售后。',
      confirmText: '我知道了',
      hideCancel: true,
    });
  },
};