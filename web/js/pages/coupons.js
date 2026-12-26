// 优惠券页：可使用 / 已使用 / 已过期 三个状态 Tab、面额、门槛、有效期、适用范围、去使用
import { api } from '../api.js';
import { state, requireLogin } from '../store.js';
import { formatMoney, formatTime } from '../format.js';
import { appEl, esc, toast, navbar, emptyState } from '../ui.js';

let page = { tab: 'available' };

const TABS = [
  { id: 'available', name: '可使用' },
  { id: 'used', name: '已使用' },
  { id: 'expired', name: '已过期' },
];

export async function render(route) {
  if (!requireLogin('coupons')) return;
  const q = route && route.query && route.query.get('tab');
  if (q && TABS.some((t) => t.id === q)) page.tab = q;
  let items = [];
  let counts = { available: 0, used: 0, expired: 0 };
  try {
    const data = await api.listCoupons();
    state.coupons = data.coupons || [];
    counts = data.counts || counts;
    items = state.coupons.filter((c) => c.state === page.tab);
  } catch (err) {
    appEl.innerHTML = navbar('优惠券', '#/profile') +
      '<div class="empty"><div class="empty-icon" data-icon="refresh"></div><div class="empty-text">' + esc(err.message || '加载失败') + '</div>' +
      '<button class="empty-btn" data-action="reload">重新加载</button></div>';
    return;
  }

  const tabsHtml = TABS.map(function (t) {
    return (
      '<button class="order-tab ' + (t.id === page.tab ? 'active' : '') + '" data-action="coupon-tab" data-tab="' + t.id + '">' +
      esc(t.name) + (counts[t.id] ? '(' + counts[t.id] + ')' : '') + '</button>'
    );
  }).join('');

  const listHtml = items.length
    ? items
        .map(function (c) {
          const disabled = c.state !== 'available';
          return (
            '<div class="coupon-card ' + (disabled ? 'disabled' : '') + '">' +
            '<div class="coupon-left"><div class="coupon-amount-big">¥' + formatMoney(c.amount).replace('.00', '') + '</div>' +
            '<div class="coupon-threshold">' + esc(c.thresholdText) + '</div></div>' +
            '<div class="coupon-info"><div class="coupon-title">' + esc(c.title) + '</div>' +
            '<div class="coupon-sub">适用范围：' + esc(c.scope) + '</div>' +
            '<div class="coupon-sub">有效期至 ' + esc(c.validUntil) + '</div>' +
            (c.state === 'used' && c.usedAt ? '<div class="coupon-sub">使用时间：' + esc(formatTime(c.usedAt)) + '</div>' : '') +
            (c.state === 'expired' ? '<div class="coupon-reason">已过期</div>' : '') +
            '</div>' +
            (c.state === 'available'
              ? '<button class="coupon-use" data-action="coupon-use" data-id="' + esc(c.id) + '">立即使用</button>'
              : '<span class="coupon-stamp">' + (c.state === 'used' ? '已使用' : '已过期') + '</span>') +
            '</div>'
          );
        })
        .join('')
    : emptyState('🎟️', page.tab === 'available' ? '暂无可用优惠券' : page.tab === 'used' ? '暂无已使用优惠券' : '暂无已过期优惠券', '去点餐', 'go-hash', '#/menu');

  appEl.innerHTML =
    navbar('优惠券', '#/profile') +
    '<div class="order-tabs">' + tabsHtml + '</div>' +
    '<main class="page coupons-page">' + listHtml + '</main>';
}

export const actions = {
  // 预选该券（与小程序一致）：写入共享 couponId，购物车/结算页会自动校验可用性
  'coupon-use': function (el) {
    if (!el.dataset.id) return;
    state.couponId = el.dataset.id;
    toast('已选中该优惠券，去点餐吧');
    location.hash = '#/menu';
  },
  'coupon-tab': function (el) {
    const tab = el.dataset.tab;
    if (!tab || tab === page.tab) return;
    page.tab = tab;
    history.replaceState(null, '', '#/coupons?tab=' + tab);
    render({ query: new URLSearchParams({ tab: tab }) });
  },
};