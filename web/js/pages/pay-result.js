// 支付成功页：支付结果反馈（成功 / 失败 / 超时 / 已取消 / 待确认）与后续引导
import { api } from '../api.js';
import { state } from '../store.js';
import { formatMoney, formatTime } from '../format.js';
import { appEl, esc, toast, navbar } from '../ui.js';

let page = { orderNo: '', failReason: '', paying: false };

function paidView(order) {
  const isPickup = order.deliveryType === 'pickup';
  const estimateLabel = isPickup ? '预计取餐时间' : '预计送达时间';
  return (
    '<main class="page result-page">' +
    '<div class="result-icon success">✓</div>' +
    '<div class="result-title">支付成功</div>' +
    '<div class="result-sub">商家将尽快为您准备餐品</div>' +
    '<div class="result-amount">¥' + formatMoney(order.totalAmount) + '</div>' +
    '<div class="sheet-card result-card">' +
    '<div class="fee-row"><span>订单编号</span><span>' + esc(order.orderNo) + '</span></div>' +
    '<div class="fee-row"><span>下单时间</span><span>' + esc(formatTime(order.createdAt)) + '</span></div>' +
    '<div class="fee-row"><span>' + estimateLabel + '</span><span>' + esc(formatTime(order.estimatedAt)) + '</span></div>' +
    '<div class="fee-row"><span>取餐方式</span><span>' + (isPickup ? '到店自取 · ' + esc(order.storeName) : '外卖配送') + '</span></div>' +
    (isPickup && order.pickupCode ? '<div class="fee-row"><span>取餐码</span><span class="pickup-code-inline">' + esc(order.pickupCode) + '</span></div>' : '') +
    '</div>' +
    '<div class="result-actions"><a class="btn primary block" href="#/order/' + encodeURIComponent(order.orderNo) + '">查看订单</a>' +
    '<a class="btn ghost block" href="#/menu">返回首页</a></div>' +
    '</main>'
  );
}

function failedView(order) {
  return (
    '<main class="page result-page">' +
    '<div class="result-icon fail">!</div>' +
    '<div class="result-title">支付失败</div>' +
    '<div class="result-sub">' + esc(page.failReason || '支付未完成，请重试') + '</div>' +
    '<div class="result-amount">¥' + formatMoney(order.totalAmount) + '</div>' +
    '<div class="sheet-card result-card">' +
    '<div class="fee-row"><span>订单编号</span><span>' + esc(order.orderNo) + '</span></div>' +
    '<div class="fee-row"><span>订单状态</span><span>待付款</span></div>' +
    '<div class="fee-row"><span>支付截止</span><span>' + esc(formatTime(order.payDeadline)) + '</span></div>' +
    '</div>' +
    '<div class="result-actions">' +
    '<button class="btn primary block ' + (page.paying ? 'disabled' : '') + '" data-action="pay-result-retry">' + (page.paying ? '支付中…' : '重新支付') + '</button>' +
    '<a class="btn ghost block" href="#/order/' + encodeURIComponent(order.orderNo) + '">查看订单</a>' +
    '<a class="btn text block" href="#/menu">返回首页</a></div>' +
    '</main>'
  );
}

function cancelledView(order, isTimeout) {
  const title = isTimeout ? '支付超时，订单已关闭' : '订单已取消';
  const sub = isTimeout
    ? '订单超过支付时限已自动关闭，库存与优惠券已退回'
    : (order.cancelReason || '订单已取消') + (order.refundStatus === 'refunded' ? ' · 已原路退款' : '');
  return (
    '<main class="page result-page">' +
    '<div class="result-icon fail">×</div>' +
    '<div class="result-title">' + title + '</div>' +
    '<div class="result-sub">' + esc(sub) + '</div>' +
    '<div class="sheet-card result-card"><div class="fee-row"><span>订单编号</span><span>' + esc(order.orderNo) + '</span></div>' +
    '<div class="fee-row"><span>订单金额</span><span>¥' + formatMoney(order.totalAmount) + '</span></div></div>' +
    '<div class="result-actions"><a class="btn primary block" href="#/order/' + encodeURIComponent(order.orderNo) + '">查看订单</a>' +
    '<a class="btn ghost block" href="#/menu">返回首页</a></div>' +
    '</main>'
  );
}

function pendingView(order) {
  return (
    '<main class="page result-page">' +
    '<div class="result-icon pending">…</div>' +
    '<div class="result-title">支付结果待确认</div>' +
    '<div class="result-sub">暂未收到支付结果，可重新支付或稍后在订单中查看</div>' +
    '<div class="result-amount">¥' + formatMoney(order.totalAmount) + '</div>' +
    '<div class="result-actions">' +
    '<button class="btn primary block ' + (page.paying ? 'disabled' : '') + '" data-action="pay-result-retry">' + (page.paying ? '支付中…' : '重新支付') + '</button>' +
    '<a class="btn ghost block" href="#/order/' + encodeURIComponent(order.orderNo) + '">查看订单</a>' +
    '<a class="btn text block" href="#/menu">返回首页</a></div>' +
    '</main>'
  );
}

export async function render(route) {
  const orderNo = route.params[0];
  if (page.orderNo !== orderNo) {
    page = { orderNo: orderNo, failReason: '', paying: false };
  }
  const fail = route.query.get('fail') === '1';
  if (fail) page.failReason = route.query.get('reason') || '支付失败，请重试';

  let order;
  try {
    order = await api.getOrder(orderNo);
  } catch (err) {
    appEl.innerHTML =
      navbar('支付结果', '#/orders') +
      '<main class="page" ><div class="empty"><div class="empty-icon" data-icon="receipt"></div><div class="empty-text">' + esc((err && err.message) || '订单不存在') + '</div>' +
      '<a class="empty-btn" href="#/orders">查看订单列表</a></div></main>';
    return;
  }

  const paidStatuses = ['PENDING_ACCEPT', 'MAKING', 'WAITING_PICKUP', 'DELIVERING', 'COMPLETED', 'PAID'];
  let content;
  if (paidStatuses.indexOf(order.status) >= 0) {
    content = paidView(order);
  } else if (order.status === 'CANCELLED') {
    content = cancelledView(order, false);
  } else if (order.status === 'CLOSED') {
    content = cancelledView(order, true);
  } else if (fail) {
    content = failedView(order);
  } else {
    content = pendingView(order);
  }
  appEl.innerHTML = navbar('支付结果', '#/orders') + content;
}

export const actions = {
  'pay-result-retry': async function () {
    if (page.paying) return;
    page.paying = true;
    page.failReason = '';
    render({ params: [page.orderNo], query: new URLSearchParams() });
    try {
      await api.payOrder(page.orderNo, state.payChannel || 'wechat');
      page.paying = false;
      toast('支付成功');
      location.hash = '#/pay-result/' + encodeURIComponent(page.orderNo);
      render({ params: [page.orderNo], query: new URLSearchParams() });
    } catch (err) {
      page.paying = false;
      page.failReason = (err && err.message) || '支付失败，请重试';
      location.hash = '#/pay-result/' + encodeURIComponent(page.orderNo) + '?fail=1&reason=' + encodeURIComponent(page.failReason);
      render({ params: [page.orderNo], query: new URLSearchParams({ fail: '1' }) });
    }
  },
};