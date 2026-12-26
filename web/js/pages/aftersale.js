// 售后申请页：选择售后类型、填写原因、查看售后进度（审核中禁止重复申请）
import { api } from '../api.js';
import { state, requireLogin } from '../store.js';
import { formatMoney } from '../format.js';
import { appEl, esc, toast, navbar } from '../ui.js';

let page = { orderNo: '', type: '仅退款', reason: '', submitting: false };
const TYPES = ['仅退款', '退货退款', '补发餐品'];

function progressHtml(order) {
  const a = order.afterSale;
  const statusText = a.status === 'pending' ? '商家审核中' : a.status === 'approved' ? '已同意' : a.status === 'rejected' ? '已拒绝' : a.status;
  return (
    '<div class="sheet-card"><div class="card-title">售后进度</div>' +
    '<div class="info-row"><span class="info-label">售后类型</span><span>' + esc(a.type) + '</span></div>' +
    '<div class="info-row"><span class="info-label">售后原因</span><span>' + esc(a.reason) + '</span></div>' +
    '<div class="info-row"><span class="info-label">处理状态</span><span class="after-status">' + esc(statusText) + '</span></div>' +
    (a.status === 'pending' ? '<div class="after-tip">售后审核中，请耐心等待，请勿重复申请</div>' : '') +
    '</div>'
  );
}

export async function render(route) {
  const orderNo = route.params[0];
  if (!requireLogin('aftersale/' + encodeURIComponent(orderNo))) return;
  if (page.orderNo !== orderNo) page = { orderNo: orderNo, type: '仅退款', reason: '', submitting: false };
  let order;
  try {
    order = await api.getOrder(orderNo);
  } catch (err) {
    appEl.innerHTML = navbar('申请售后', '#/orders') + '<main class="page"><div class="empty"><div class="empty-icon" data-icon="receipt"></div><div class="empty-text">' + esc(err.message || '订单不存在') + '</div><a class="empty-btn" href="#/orders">返回订单列表</a></div></main>';
    return;
  }
  state.order = order;
  const back = '#/order/' + encodeURIComponent(orderNo);
  if (order.afterSale) {
    appEl.innerHTML = navbar('售后进度', back) + '<main class="page aftersale-page">' + progressHtml(order) + '</main>';
    return;
  }
  if (order.status !== 'COMPLETED') {
    appEl.innerHTML = navbar('申请售后', back) + '<main class="page"><div class="empty"><div class="empty-icon" data-icon="chat"></div><div class="empty-text">订单完成后才能申请售后</div><a class="empty-btn" href="' + back + '">返回订单详情</a></div></main>';
    return;
  }
  const typesHtml = TYPES.map(function (t) {
    return '<button class="slot ' + (page.type === t ? 'active' : '') + '" data-action="aftersale-type" data-type="' + esc(t) + '">' + esc(t) + '</button>';
  }).join('');
  appEl.innerHTML =
    navbar('申请售后', back) +
    '<main class="page aftersale-page">' +
    '<div class="sheet-card"><div class="card-title">订单信息</div>' +
    '<div class="info-row"><span class="info-label">订单编号</span><span>' + esc(order.orderNo) + '</span></div>' +
    '<div class="info-row"><span class="info-label">实付金额</span><span>¥' + formatMoney(order.totalAmount) + '</span></div></div>' +
    '<div class="sheet-card"><div class="card-title">售后类型</div><div class="slot-list">' + typesHtml + '</div></div>' +
    '<div class="sheet-card"><div class="card-title">售后原因<span class="required-hint">必填</span></div>' +
    '<textarea id="aftersale-reason" class="textarea" maxlength="200" placeholder="请描述遇到的问题，例如：少送一份、餐品撒漏等（200 字以内）">' + esc(page.reason) + '</textarea></div>' +
    '<div class="form-actions"><button class="btn primary block ' + (page.submitting ? 'disabled' : '') + '" data-action="aftersale-submit">' + (page.submitting ? '提交中…' : '提交申请') + '</button></div>' +
    '</main>';
}

export const actions = {
  'aftersale-type': function (el) {
    if (!el.dataset.type) return;
    page.type = el.dataset.type;
    render({ params: [page.orderNo] });
  },
  'aftersale-submit': async function () {
    if (page.submitting) return;
    if (!page.reason || !page.reason.trim()) {
      toast('请填写售后原因');
      return;
    }
    page.submitting = true;
    render({ params: [page.orderNo] });
    try {
      await api.applyAfterSale(page.orderNo, { type: page.type, reason: page.reason.trim() });
      page.submitting = false;
      toast('售后申请已提交，商家审核中');
      location.hash = '#/order/' + encodeURIComponent(page.orderNo);
    } catch (err) {
      page.submitting = false;
      toast((err && err.message) || '提交失败');
      render({ params: [page.orderNo] });
    }
  },
};

export function onInput(event) {
  const t = event.target;
  if (t && t.id === 'aftersale-reason') page.reason = t.value;
}