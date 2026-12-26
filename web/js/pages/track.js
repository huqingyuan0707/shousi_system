// 配送跟踪页：外卖订单六个节点时间线
import { api } from '../api.js';
import { requireLogin } from '../store.js';
import { formatTime } from '../format.js';
import { appEl, esc, navbar } from '../ui.js';

function trackHtml(order) {
  const points = [
    ['已下单', order.createdAt, false],
    ['已支付', order.paidAt, false],
    ['商家已接单', order.acceptedAt, false],
    ['骑手配送中', order.deliveringAt, false],
    ['预计送达', order.estimatedAt, true],
    ['已确认收货', order.completedAt, false],
  ];
  const rows = points
    .map(function (p) {
      const done = !!p[1] && !p[2];
      const timeText = p[1] ? formatTime(p[1]) : p[2] ? '' : '等待中';
      return (
        '<div class="track-line"><span class="track-dot ' + (done ? 'done' : p[2] ? 'eta' : '') + '"></span>' +
        '<span class="track-label ' + (done ? 'bold' : '') + '">' + esc(p[0]) + '</span>' +
        '<span class="track-time">' + esc(timeText) + '</span></div>'
      );
    })
    .join('');
  const addr = order.address || {};
  return (
    '<div class="sheet-card">' +
    '<div class="card-title">订单 ' + esc(order.orderNo) + '</div>' +
    '<div class="info-row"><span class="info-label">当前状态</span><span>' + esc(order.statusText) + '</span></div>' +
    '<div class="info-row"><span class="info-label">收货人</span><span>' + esc(addr.name || '') + ' ' + esc(addr.phone || '') + '</span></div>' +
    '<div class="info-row"><span class="info-label">收货地址</span><span>' + esc(addr.detail || '') + '</span></div>' +
    '</div>' +
    '<div class="sheet-card delivery-card"><div class="card-title">配送跟踪</div>' + rows +
    '<div class="tiny muted">配送进度将随商家与骑手操作实时更新；预计送达时间仅供参考。</div></div>'
  );
}

export async function render(route) {
  const orderNo = route.params[0];
  if (!requireLogin('track/' + encodeURIComponent(orderNo))) return;
  let order;
  try {
    order = await api.getOrder(orderNo);
  } catch (err) {
    appEl.innerHTML =
      navbar('配送跟踪', '#/orders') +
      '<main class="page"><div class="empty"><div class="empty-icon" data-icon="receipt"></div><div class="empty-text">' +
      esc((err && err.message) || '订单不存在') +
      '</div><a class="empty-btn" href="#/orders">返回订单列表</a></div></main>';
    return;
  }
  const back = '#/order/' + encodeURIComponent(orderNo);
  if (order.deliveryType === 'pickup') {
    appEl.innerHTML =
      navbar('配送跟踪', back) +
      '<main class="page"><div class="empty"><div class="empty-icon" data-icon="receipt"></div><div class="empty-text">到店自取订单无需配送跟踪</div>' +
      '<a class="empty-btn" href="' + back + '">返回订单详情</a></div></main>';
    return;
  }
  appEl.innerHTML = navbar('配送跟踪', back) + '<main class="page track-page">' + trackHtml(order) + '</main>';
}

export const actions = {};
