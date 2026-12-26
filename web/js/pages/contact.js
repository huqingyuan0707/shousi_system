// 联系商家页：当前门店或订单所属门店的电话、地址与营业时间
import { api } from '../api.js';
import { state, currentStore } from '../store.js';
import { appEl, esc, navbar } from '../ui.js';

function storeById(id) {
  const stores = (state.meta && state.meta.stores) || [];
  return stores.find(function (s) {
    return s.id === id;
  }) || null;
}

export async function render(route) {
  let store = currentStore();
  const orderNo = route && route.query && route.query.get('orderNo');
  if (orderNo) {
    try {
      const order = await api.getOrder(orderNo);
      if (order && order.storeId) store = storeById(order.storeId) || store;
    } catch (e) {
      store = currentStore();
    }
  }
  const back = orderNo ? '#/order/' + encodeURIComponent(orderNo) : '#/profile';
  appEl.innerHTML =
    navbar('联系商家', back) +
    '<main class="page contact-page">' +
    '<div class="sheet-card contact-card">' +
    '<div class="contact-store">' + esc(store.fullName || store.name) + '</div>' +
    '<div class="contact-line">门店电话：' + esc(store.phone) + '</div>' +
    '<div class="contact-line">门店地址：' + esc(store.address || '') + '</div>' +
    '<div class="contact-line">营业时间：' + esc(store.businessHours || '') + '</div>' +
    (orderNo ? '<div class="contact-line">订单号：' + esc(orderNo) + '</div>' : '') +
    '<a class="btn primary block" href="tel:' + esc(store.phone) + '">拨打门店电话</a>' +
    '</div>' +
    '</main>';
}

export const actions = {};
