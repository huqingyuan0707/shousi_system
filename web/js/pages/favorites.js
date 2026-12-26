// 收藏商品页：收藏列表、取消收藏、加入购物车、空状态
import { api } from '../api.js';
import { state, requireLogin } from '../store.js';
import { formatMoney, formatPriceShort } from '../format.js';
import { appEl, esc, toast, navbar, dishImg, stars, emptyState, animateAdd } from '../ui.js';
import { addDishToCart, ensureDeliveryReady } from './menu.js';

export async function render() {
  if (!requireLogin('favorites')) return;
  let dishes = [];
  try {
    const data = await api.listFavorites();
    state.favorites = data.favorites || [];
    dishes = data.dishes || [];
  } catch (err) {
    appEl.innerHTML = navbar('收藏商品', '#/profile') +
      '<div class="empty"><div class="empty-icon" data-icon="refresh"></div><div class="empty-text">' + esc(err.message || '加载失败') + '</div>' +
      '<button class="empty-btn" data-action="reload">重新加载</button></div>';
    return;
  }
  if (!dishes.length) {
    appEl.innerHTML = navbar('收藏商品', '#/profile') + '<main class="page">' +
      emptyState('⭐', '还没有收藏商品，去点单看看吧', '去点餐', 'go-hash', '#/menu') + '</main>';
    return;
  }
  const rows = dishes
    .map(function (d) {
      const disabled = d.onSale === false || d.soldOut;
      return (
        '<div class="fav-card">' +
        '<div class="fav-main" data-action="dish-open" data-id="' + esc(d.id) + '">' +
        '<div class="dish-thumb">' + dishImg(d, 'dish-img') + '</div>' +
        '<div class="dish-info"><div class="dish-name">' + esc(d.name) + '</div>' +
        '<div class="dish-meta">' + stars(d.rating) + '<span>月销 ' + esc(d.sales || 0) + '</span></div>' +
        '<div class="dish-price">¥' + formatPriceShort(d.unitPriceDefault) + (d.hasExtraPrice ? '<span class="price-from"> 起</span>' : '') +
        (disabled ? '<span class="invalid-tag">' + (d.onSale === false ? '商品已下架' : '已售罄') + '</span>' : '') + '</div></div>' +
        '</div>' +
        '<div class="fav-ops">' +
        '<button class="order-btn" data-action="fav-remove" data-id="' + esc(d.id) + '">取消收藏</button>' +
        (disabled
          ? '<button class="order-btn primary disabled" disabled>' + (d.onSale === false ? '已下架' : '已售罄') + '</button>'
          : '<button class="order-btn primary" data-action="fav-add" data-id="' + esc(d.id) + '">加入购物车</button>') +
        '</div></div>'
      );
    })
    .join('');
  appEl.innerHTML = navbar('收藏商品', '#/profile') + '<main class="page fav-page">' + rows + '</main>';
}

export const actions = {
  'dish-open': function (el) {
    if (el.dataset.id) location.hash = '#/dish/' + encodeURIComponent(el.dataset.id);
  },
  'fav-remove': async function (el) {
    try {
      const data = await api.removeFavorite(el.dataset.id);
      state.favorites = data.favorites || [];
      toast('已取消收藏');
      render();
    } catch (err) {
      toast((err && err.message) || '操作失败');
    }
  },
  'fav-add': async function (el) {
    if (!(await ensureDeliveryReady())) return;
    const dish = state.dishes.find((d) => d.id === el.dataset.id);
    if (!dish) return;
    if (dish.needsSpecSelection) {
      location.hash = '#/dish/' + encodeURIComponent(dish.id);
      return;
    }
    if (addDishToCart(dish, [], 1)) {
      render();
      animateAdd(document.querySelector('[data-action="fav-add"][data-id="' + dish.id + '"]'));
    }
  },
};