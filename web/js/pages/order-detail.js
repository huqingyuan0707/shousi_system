// 订单详情页：状态进度、取餐码/配送进度、取餐或配送信息、商品明细、费用、订单信息、售后入口与演示用商家操作
import { api } from '../api.js';
import { state, dishById, payChannelName } from '../store.js';
import { formatMoney, formatTime } from '../format.js';
import { PROGRESS_STEPS, progressIndex } from '../constants.js';
import { appEl, esc, toast, showModal, navbar, dishImg, stars } from '../ui.js';
import { reorder, showPickupCode, contactMerchant } from './shared.js';

let busy = false;

function statusDesc(order) {
  switch (order.status) {
    case 'PENDING_PAY':
      return '请在 ' + formatTime(order.payDeadline) + ' 前完成支付，超时订单将自动关闭';
    case 'PENDING_ACCEPT':
      return '已支付成功，等待商家接单';
    case 'MAKING':
      return '商家已接单，正在为您制作';
    case 'WAITING_PICKUP':
      return '餐品已备好，请凭取餐码到店取餐';
    case 'DELIVERING':
      return '骑手已取餐，正在配送中';
    case 'COMPLETED':
      return '订单已完成，感谢您的惠顾';
    case 'CANCELLED':
      return (order.cancelledBy === 'merchant' ? '商家拒单：' : '取消原因：') + (order.cancelReason || '用户取消') + (order.refundStatus === 'refunded' ? ' · 已原路退款' : '');
    case 'CLOSED':
      return '支付超时，订单已自动关闭';
    default:
      return '';
  }
}

function statusClass(s) {
  if (s === 'COMPLETED') return 'done';
  if (s === 'CANCELLED' || s === 'CLOSED') return 'closed';
  return 'active';
}

function progressHtml(order) {
  if (order.status === 'CANCELLED' || order.status === 'CLOSED') return '';
  const idx = progressIndex(order);
  if (idx < 0) return '';
  const steps = PROGRESS_STEPS.map(function (name, i) {
    const done = i < idx || (i === idx && order.status === 'COMPLETED');
    const current = i === idx && order.status !== 'COMPLETED';
    let label = name;
    if (i === 4) label = order.deliveryType === 'pickup' ? '待取餐' : '配送中';
    return (
      '<div class="step ' + (done ? 'done' : '') + (current ? 'current' : '') + '">' +
      '<div class="step-dot">' + (done ? '✓' : i + 1) + '</div>' +
      '<div class="step-name">' + label + '</div></div>'
    );
  }).join('<div class="step-line"></div>');
  return '<div class="sheet-card steps-card"><div class="steps">' + steps + '</div></div>';
}

function pickupCodeHtml(order) {
  if (order.deliveryType !== 'pickup' || !order.pickupCode) return '';
  // 与小程序一致：仅待接单/制作中/待取餐展示取餐码
  if (['PENDING_ACCEPT', 'MAKING', 'WAITING_PICKUP'].indexOf(order.status) < 0) return '';
  return (
    '<div class="sheet-card pickup-card"><div class="pickup-label">取餐码</div>' +
    '<div class="pickup-code">' + esc(order.pickupCode) + '</div>' +
    '<div class="pickup-hint">' + (order.status === 'WAITING_PICKUP' ? '餐品已备好，请到店出示取餐码取餐' : '餐品备好后请凭取餐码到店取餐') + '</div></div>'
  );
}

function deliveryProgressHtml(order) {
  // 配送跟踪时间线（与小程序一致）：外卖已支付订单展示六个节点时间
  if (order.deliveryType === 'pickup') return '';
  if (['CANCELLED', 'CLOSED'].indexOf(order.status) >= 0 || !order.paidAt) return '';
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
      const label = p[0];
      const at = p[1];
      const eta = p[2];
      const done = !!at && !eta;
      const timeText = at ? formatTime(at) : eta ? '' : '等待中';
      return (
        '<div class="track-line"><span class="track-dot ' + (done ? 'done' : eta ? 'eta' : '') + '"></span>' +
        '<span class="track-label ' + (done ? 'bold' : '') + '">' + esc(label) + '</span>' +
        '<span class="track-time">' + esc(timeText) + '</span></div>'
      );
    })
    .join('');
  return (
    '<div class="sheet-card delivery-card"><div class="card-title">配送跟踪</div>' + rows +
    '<div class="tiny muted">配送进度将随商家与骑手操作实时更新；预计送达时间仅供参考。</div></div>'
  );
}

function infoHtml(order) {
  if (order.deliveryType === 'pickup') {
    const s = order.pickupStore || {};
    return (
      '<div class="sheet-card"><div class="card-title">' + (order.status === 'COMPLETED' || order.status === 'CANCELLED' || order.status === 'CLOSED' ? '取餐信息' : '取餐信息') + '</div>' +
      '<div class="info-row"><span class="info-label">取餐门店</span><span>' + esc(s.name || order.storeName) + '</span></div>' +
      '<div class="info-row"><span class="info-label">门店地址</span><span>' + esc(s.address || '') + '</span></div>' +
      '<div class="info-row"><span class="info-label">联系电话</span><span>' + esc(s.phone || '') + '</span></div>' +
      '<div class="info-row"><span class="info-label">联系人</span><span>' + esc((order.contact && order.contact.name) || '食客') + ((order.contact && order.contact.phone) ? ' ' + esc(order.contact.phone) : '') + '</span></div>' +
      '<div class="info-row"><span class="info-label">取餐时间</span><span>' + esc(order.pickupTime || '') + '</span></div>' +
      '</div>'
    );
  }
  const a = order.address || {};
  return (
    '<div class="sheet-card"><div class="card-title">配送信息</div>' +
    '<div class="info-row"><span class="info-label">收货人</span><span>' + esc(a.name || '') + ' ' + esc(a.phone || '') + '</span></div>' +
    '<div class="info-row"><span class="info-label">收货地址</span><span>' + esc(a.detail || '') + '</span></div>' +
    '<div class="info-row"><span class="info-label">配送时间</span><span>' + esc(order.deliveryTime || '') + '</span></div>' +
    '</div>'
  );
}

function itemsHtml(order) {
  const list = order.items
    .map(function (it) {
      const dish = dishById(it.dishId) || { name: it.name, image: it.image };
      return (
        '<div class="co-item">' +
        dishImg(dish, 'co-img') +
        '<div class="co-info"><div class="co-name">' + esc(it.name) + '</div><div class="co-spec">' + esc(it.specText) + ' · ×' + it.qty + '</div></div>' +
        '<div class="co-price">¥' + formatMoney(it.unitPrice * it.qty) + '</div></div>'
      );
    })
    .join('');
  return (
    '<div class="sheet-card"><div class="card-title">商品明细</div>' + list +
    '<div class="fee-row"><span>商品小计</span><span>¥' + formatMoney(order.goodsAmount) + '</span></div>' +
    '<div class="fee-row"><span>打包费</span><span>¥' + formatMoney(order.packingFee) + '</span></div>' +
    '<div class="fee-row"><span>配送费</span><span>¥' + formatMoney(order.deliveryFee) + '</span></div>' +
    '<div class="fee-row"><span>优惠金额' + (order.couponTitle ? '（' + esc(order.couponTitle) + '）' : '') + '</span><span class="discount">-¥' + formatMoney(order.couponDiscount) + '</span></div>' +
    '<div class="fee-row total"><span>实付金额</span><span>¥' + formatMoney(order.totalAmount) + '</span></div>' +
    '</div>'
  );
}

function metaHtml(order) {
  const rows = [
    ['订单编号', order.orderNo],
    ['下单时间', formatTime(order.createdAt)],
    ['支付时间', order.paidAt ? formatTime(order.paidAt) : '—'],
    ['支付方式', order.payChannel ? payChannelName(order.payChannel) : '—'],
    ['取餐方式', order.deliveryType === 'pickup' ? '到店自取' : '外卖配送'],
    ['订单备注', order.remark || '无'],
  ];
  if (order.cancelledAt) rows.push(['取消时间', formatTime(order.cancelledAt)]);
  if (order.cancelReason) rows.push(['取消原因', order.cancelReason]);
  if (order.refundStatus && order.refundStatus !== 'none') rows.push(['退款状态', order.refundStatus === 'refunded' ? '已原路退款' : '退款处理中']);
  return (
    '<div class="sheet-card">' +
    rows
      .map(function (r) {
        return '<div class="info-row"><span class="info-label">' + esc(r[0]) + '</span><span class="info-value">' + esc(r[1]) + '</span></div>';
      })
      .join('') +
    '</div>'
  );
}

function reviewHtml(order) {
  if (!order.review) return '';
  const r = order.review;
  const images = (r.images || [])
    .map(function (src) {
      return '<img class="review-thumb" src="' + esc(src) + '" alt="评价图片" />';
    })
    .join('');
  return (
    '<div class="sheet-card"><div class="card-title">我的评价</div>' +
    '<div class="review-stars">' + stars(r.rating) + (r.anonymous ? '<span class="tag">匿名评价</span>' : '') + '</div>' +
    '<div class="review-subs">口味 ' + r.taste + ' · 包装 ' + r.packaging + ' · 服务 ' + r.service + '</div>' +
    (r.content ? '<div class="review-content">' + esc(r.content) + '</div>' : '') +
    (images ? '<div class="review-images">' + images + '</div>' : '') +
    '</div>'
  );
}

function afterSaleHtml(order) {
  const a = order.afterSale;
  if (!a) return '';
  const statusText = a.status === 'pending' ? '商家审核中' : a.status === 'approved' ? '已同意' : a.status === 'rejected' ? '已拒绝' : a.status;
  return (
    '<div class="sheet-card"><div class="card-title">售后进度</div>' +
    '<div class="info-row"><span class="info-label">售后类型</span><span>' + esc(a.type) + '</span></div>' +
    '<div class="info-row"><span class="info-label">售后原因</span><span>' + esc(a.reason) + '</span></div>' +
    '<div class="info-row"><span class="info-label">处理状态</span><span class="after-status">' + esc(statusText) + '</span></div>' +
    (a.status === 'pending' ? '<div class="after-tip">售后审核中，请耐心等待，审核期间请勿重复申请</div>' : '') +
    '</div>'
  );
}

function actionsHtml(order) {
  const s = order.status;
  const isPickup = order.deliveryType === 'pickup';
  const no = esc(order.orderNo);
  const list = [];
  function btn(action, text, primary, extra) {
    list.push('<button class="btn ' + (primary ? 'primary' : 'ghost') + ' ' + (extra || '') + '" data-action="' + action + '" data-no="' + no + '">' + esc(text) + '</button>');
  }
  if (s === 'PENDING_PAY') {
    btn('detail-cancel', '取消订单');
    btn('detail-pay', '立即支付', true);
  } else if (s === 'PENDING_ACCEPT') {
    if (isPickup) btn('detail-pickup-code', '查看取餐码', true);
    btn('detail-cancel', '取消订单');
    btn('detail-contact', '联系商家');
  } else if (s === 'MAKING' || s === 'PAID') {
    if (isPickup) btn('detail-pickup-code', '查看取餐码', true);
    btn('detail-contact', '联系商家');
  } else if (s === 'WAITING_PICKUP') {
    btn('detail-pickup-code', '查看取餐码', true);
    btn('detail-contact', '联系商家');
  } else if (s === 'DELIVERING') {
    btn('detail-contact', '联系商家');
  } else if (s === 'COMPLETED') {
    btn('detail-reorder', '再次下单', !!order.reviewed);
    if (!order.reviewed) btn('detail-review', '评价', true);
    if (!order.afterSale) btn('detail-after-sale', '申请售后');
  } else if (s === 'CANCELLED' || s === 'CLOSED') {
    btn('detail-reorder', '再次下单', true);
  }
  return list.length ? '<div class="detail-actions">' + list.join('') + '</div>' : '';
}

// 演示用：模拟商家端 / 骑手端操作，用于在无商家后台的情况下走完整个状态流转
function demoHtml(order) {
  const s = order.status;
  const no = esc(order.orderNo);
  let inner = '';
  if (s === 'PENDING_ACCEPT') {
    inner =
      '<button class="demo-btn" data-action="detail-demo" data-no="' + no + '" data-to="MAKING">模拟商家接单</button>' +
      '<button class="demo-btn danger" data-action="detail-reject" data-no="' + no + '">模拟商家拒单</button>';
  } else if (s === 'MAKING') {
    const to = order.deliveryType === 'pickup' ? 'WAITING_PICKUP' : 'DELIVERING';
    const label = order.deliveryType === 'pickup' ? '模拟出餐完成（待取餐）' : '模拟骑手取餐（配送中）';
    inner = '<button class="demo-btn" data-action="detail-demo" data-no="' + no + '" data-to="' + to + '">' + label + '</button>';
  } else if (s === 'WAITING_PICKUP') {
    inner = '<button class="demo-btn" data-action="detail-demo" data-no="' + no + '" data-to="COMPLETED">模拟到店取餐完成</button>';
  } else if (s === 'DELIVERING') {
    inner = '<button class="demo-btn" data-action="detail-demo" data-no="' + no + '" data-to="COMPLETED">模拟送达并完成</button>';
  }
  if (!inner) return '';
  return (
    '<div class="demo-box"><div class="demo-title">演示操作（模拟商家 / 骑手端）</div><div class="demo-actions">' + inner + '</div>' +
    '<div class="demo-tip">接入真实商家后台后，这些操作由商家端 / 骑手端触发，无需在此展示。</div></div>'
  );
}

export async function render(route) {
  const orderNo = route.params[0];
  let order;
  try {
    order = await api.getOrder(orderNo);
  } catch (err) {
    appEl.innerHTML =
      navbar('订单详情', '#/orders') +
      '<main class="page"><div class="empty"><div class="empty-icon" data-icon="receipt"></div><div class="empty-text">' + esc((err && err.message) || '订单不存在') + '</div>' +
      '<a class="empty-btn" href="#/orders">返回订单列表</a></div></main>';
    return;
  }
  state.order = order;
  state.orderNo = orderNo;

  appEl.innerHTML =
    navbar('订单详情', '#/orders') +
    '<main class="page order-detail-page">' +
    '<div class="status-banner ' + statusClass(order.status) + '">' +
    '<div class="status-title">' + esc(order.statusText) + '</div>' +
    '<div class="status-desc">' + esc(statusDesc(order)) + '</div>' +
    '</div>' +
    progressHtml(order) +
    pickupCodeHtml(order) +
    deliveryProgressHtml(order) +
    infoHtml(order) +
    itemsHtml(order) +
    reviewHtml(order) +
    afterSaleHtml(order) +
    metaHtml(order) +
    actionsHtml(order) +
    demoHtml(order) +
    '<div class="cart-bottom-space"></div>' +
    '</main>';
}

async function runAction(fn) {
  if (busy) return;
  busy = true;
  try {
    await fn();
  } catch (err) {
    toast((err && err.message) || '操作失败');
  } finally {
    busy = false;
  }
}

function refresh() {
  return render({ params: [state.orderNo], query: new URLSearchParams() });
}

async function doPay(orderNo) {
  const ok = await showModal({
    title: '确认支付',
    content: '订单 ' + orderNo + ' 待支付，是否立即支付？',
    confirmText: '立即支付',
    cancelText: '稍后支付',
  });
  if (!ok) return;
  try {
    await api.payOrder(orderNo, state.payChannel || 'wechat');
    location.hash = '#/pay-result/' + encodeURIComponent(orderNo);
  } catch (err) {
    location.hash = '#/pay-result/' + encodeURIComponent(orderNo) + '?fail=1&reason=' + encodeURIComponent((err && err.message) || '支付失败');
  }
}

export const actions = {
  'detail-pay': function (el) {
    return doPay(el.dataset.no);
  },
  'detail-cancel': async function (el) {
    const ok = await showModal({
      title: '取消订单',
      content: '确定要取消该订单吗？已支付的订单将原路退款，优惠券与库存会一并退回。',
      confirmText: '确认取消',
      cancelText: '再想想',
    });
    if (!ok) return;
    await runAction(async function () {
      await api.cancelOrder(el.dataset.no);
      toast('订单已取消');
      await refresh();
    });
  },
  'detail-pickup-code': function () {
    showPickupCode(state.order);
  },
  'detail-contact': function () {
    contactMerchant(state.order);
  },
  'detail-reorder': function () {
    const result = reorder(state.order);
    if (result.added > 0) location.hash = '#/cart';
  },
  'detail-review': function () {
    location.hash = '#/review/' + encodeURIComponent(state.orderNo);
  },
  'detail-after-sale': function () {
    if (state.order && state.order.afterSale) {
      toast('售后审核中，请勿重复申请');
      return;
    }
    location.hash = '#/aftersale/' + encodeURIComponent(state.orderNo);
  },
  'detail-demo': function (el) {
    return runAction(async function () {
      await api.transitionOrder(el.dataset.no, el.dataset.to);
      toast('操作成功');
      await refresh();
    });
  },
  'detail-reject': function (el) {
    const reason = window.prompt('请输入拒单原因（必填，50 字以内）', '食材售罄');
    if (reason === null) return;
    return runAction(async function () {
      await api.rejectOrder(el.dataset.no, reason);
      toast('已拒单并退款');
      await refresh();
    });
  },
};