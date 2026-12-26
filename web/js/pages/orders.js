// 订单列表页：状态 Tab（全部/待付款/待取餐/配送中/已完成/已取消）与按状态展示的操作按钮
import { api } from '../api.js';
import { state, dishById, requireLogin } from '../store.js';
import { formatMoney, formatTime } from '../format.js';
import { ORDER_FILTERS } from '../constants.js';
import { appEl, esc, toast, showModal, navbar, tabbar, dishImg, hydrateIcons } from '../ui.js';
import { reorder, showPickupCode } from './shared.js';

function orderButtons(order) {
  const s = order.status;
  const isPickup = order.deliveryType === 'pickup';
  const btns = [];
  function add(action, text, primary, extra) {
    btns.push(
      '<button class="order-btn ' + (primary ? 'primary' : '') + '" data-action="' + action + '" data-no="' + esc(order.orderNo) + '"' + (extra || '') + '>' + esc(text) + '</button>'
    );
  }
  if (s === 'PENDING_PAY') {
    add('order-pay', '去支付', true);
    add('order-cancel', '取消订单', false);
  } else if (s === 'PENDING_ACCEPT') {
    if (isPickup) add('order-pickup-code', '查看取餐码', true);
    else add('order-open', '查看订单', true);
    add('order-cancel', '取消订单', false);
  } else if (s === 'MAKING' || s === 'PAID') {
    if (isPickup) add('order-pickup-code', '查看取餐码', true);
    else add('order-open', '查看订单', true);
    add('order-cancel', '取消订单', false);
  } else if (s === 'WAITING_PICKUP') {
    add('order-pickup-code', '查看取餐码', true);
    add('order-cancel', '取消订单', false);
  } else if (s === 'DELIVERING') {
    add('order-track', '查看配送状态', true);
    add('order-contact', '联系商家', false);
  } else if (s === 'COMPLETED') {
    add('order-reorder', '再次下单', true);
    if (order.reviewed) add('order-open', '查看评价', false);
    else add('order-review', '评价', false);
  } else if (s === 'CANCELLED' || s === 'CLOSED') {
    add('order-reorder', '再次下单', true);
    add('order-open', '查看详情', false);
  }
  return btns.join('');
}

function cardHtml(order) {
  const itemsHtml = order.items
    .map(function (it) {
      const dish = dishById(it.dishId) || { name: it.name, image: it.image };
      return (
        '<div class="order-item">' +
        dishImg(dish, 'order-img') +
        '<div class="order-item-info"><div class="order-item-name">' + esc(it.name) + '</div>' +
        '<div class="order-item-spec">' + esc(it.specText) + '</div></div>' +
        '<div class="order-item-right"><div>¥' + formatMoney(it.unitPrice) + '</div><div class="order-item-qty">×' + it.qty + '</div></div>' +
        '</div>'
      );
    })
    .join('');
  return (
    '<div class="order-card">' +
    '<div class="order-head" data-action="order-open" data-no="' + esc(order.orderNo) + '">' +
    '<div><span class="order-type">' + (order.deliveryType === 'pickup' ? '到店自取' : '外卖配送') + '</span>' +
    '<span class="order-store">' + esc(order.storeName || '') + '</span></div>' +
    '<span class="order-status status-' + esc(order.status) + '">' + esc(order.statusText) + '</span>' +
    '</div>' +
    '<div class="order-no">订单号 ' + esc(order.orderNo) + ' · ' + esc(formatTime(order.createdAt)) + '</div>' +
    '<div class="order-items" data-action="order-open" data-no="' + esc(order.orderNo) + '">' + itemsHtml + '</div>' +
    (order.deliveryType === 'pickup' && order.pickupCode && ['PENDING_ACCEPT', 'MAKING', 'WAITING_PICKUP'].indexOf(order.status) >= 0
      ? '<div class="order-pickup-tip">取餐码 <b>' + esc(order.pickupCode) + '</b>' + (order.status === 'WAITING_PICKUP' ? ' · 请到店取餐' : '') + '</div>'
      : '') +
    '<div class="order-sum">共 ' + order.count + ' 件 · 实付 <b>¥' + formatMoney(order.totalAmount) + '</b>' +
    (order.couponDiscount > 0 ? '<span class="order-saved">已优惠 ¥' + formatMoney(order.couponDiscount) + '</span>' : '') +
    '</div>' +
    '<div class="order-actions">' + orderButtons(order) + '</div>' +
    '</div>'
  );
}

const PAGE_SIZE = 10;
let ordersObserver = null;
let appendNextChunk = null;

export async function render(route) {
  if (!requireLogin('orders')) return;
  const queryFilter = route && route.query && route.query.get('filter');
  const filter = ORDER_FILTERS.some((f) => f.id === queryFilter) ? queryFilter : state.filter || 'all';
  state.filter = filter;
  let orders = [];
  let loadError = '';
  try {
    const data = await api.listOrders(filter);
    orders = data.orders || [];
  } catch (err) {
    loadError = (err && err.message) || '订单加载失败';
  }
  state.orders = orders;

  const tabsHtml = ORDER_FILTERS.map(function (f) {
    return (
      '<a class="order-tab ' + (f.id === filter ? 'active' : '') + '" href="#/orders?filter=' + f.id + '">' + esc(f.name) + '</a>'
    );
  }).join('');

  let body;
  if (loadError) {
    body =
      '<div class="empty"><div class="empty-icon" data-icon="refresh"></div><div class="empty-text">' + esc(loadError) + '</div>' +
      '<button class="empty-btn" data-action="reload">重新加载</button></div>';
  } else if (!orders.length) {
    body =
      '<div class="empty"><div class="empty-icon" data-icon="receipt"></div><div class="empty-text">暂无' + (filter === 'all' ? '' : esc((ORDER_FILTERS.find((f) => f.id === filter) || {}).name)) + '订单</div>' +
      '<a class="empty-btn" href="#/menu">去点餐</a></div>';
  } else {
    // 分页渲染：首屏 PAGE_SIZE 条，触底（哨兵进入视口）追加下一页（与小程序一致）
    body =
      orders.slice(0, PAGE_SIZE).map(cardHtml).join('') +
      '<div id="orders-sentinel" class="list-tip">' + (orders.length > PAGE_SIZE ? '加载中…' : '没有更多订单了') + '</div>';
  }

  appEl.innerHTML =
    navbar('我的订单') +
    '<div class="order-tabs">' + tabsHtml + '</div>' +
    '<main class="page orders-page" id="orders-page">' + body + '</main>' +
    tabbar('orders');

  if (ordersObserver) {
    ordersObserver.disconnect();
    ordersObserver = null;
  }
  appendNextChunk = null;
  const sentinel = document.getElementById('orders-sentinel');
  if (sentinel && orders.length > PAGE_SIZE) {
    let rendered = PAGE_SIZE;
    appendNextChunk = function () {
      const nextSlice = state.orders.slice(rendered, rendered + PAGE_SIZE);
      if (!nextSlice.length) return;
      rendered += nextSlice.length;
      sentinel.insertAdjacentHTML('beforebegin', nextSlice.map(cardHtml).join(''));
      hydrateIcons(document.getElementById('orders-page'));
      if (rendered >= state.orders.length) {
        sentinel.textContent = '没有更多订单了';
        if (ordersObserver) ordersObserver.disconnect();
      }
    };
    if ('IntersectionObserver' in window) {
      ordersObserver = new IntersectionObserver(
        function (entries) {
          if (entries[0].isIntersecting && appendNextChunk) appendNextChunk();
        },
        { rootMargin: '200px' }
      );
      ordersObserver.observe(sentinel);
    } else {
      sentinel.innerHTML = '<button class="btn ghost" data-action="orders-more">加载更多</button>';
    }
  }
}

async function payOrder(orderNo) {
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

async function cancelOrder(orderNo) {
  const ok = await showModal({ title: '取消订单', content: '确定要取消该订单吗？已支付的订单将原路退款，优惠券与库存会一并退回。', confirmText: '确认取消', cancelText: '再想想' });
  if (!ok) return;
  try {
    await api.cancelOrder(orderNo);
    toast('订单已取消');
    render({ query: new URLSearchParams({ filter: state.filter || 'all' }) });
  } catch (err) {
    toast((err && err.message) || '取消失败');
  }
}

export const actions = {
  'orders-more': function () {
    if (appendNextChunk) appendNextChunk();
  },
  'order-open': function (el) {
    if (el.dataset.no) location.hash = '#/order/' + encodeURIComponent(el.dataset.no);
  },
  'order-pay': function (el) {
    payOrder(el.dataset.no);
  },
  'order-cancel': function (el) {
    cancelOrder(el.dataset.no);
  },
  'order-pickup-code': function (el) {
    const order = state.orders.find((o) => o.orderNo === el.dataset.no);
    showPickupCode(order);
  },
  'order-contact': function (el) {
    const no = el.dataset.no ? '?orderNo=' + encodeURIComponent(el.dataset.no) : '';
    location.hash = '#/contact' + no;
  },
  'order-track': function (el) {
    if (el.dataset.no) location.hash = '#/track/' + encodeURIComponent(el.dataset.no);
  },
  'order-reorder': function (el) {
    const order = state.orders.find((o) => o.orderNo === el.dataset.no);
    if (!order) return;
    const result = reorder(order);
    if (result.added > 0) location.hash = '#/cart';
  },
  'order-review': function (el) {
    location.hash = '#/review/' + encodeURIComponent(el.dataset.no);
  },
};