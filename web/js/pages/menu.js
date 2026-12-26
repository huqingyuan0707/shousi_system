// 首页点单页：门店/自取外卖切换、搜索入口、活动提示、左分类右商品、商品加购、悬浮购物车栏、底部 Tab
import { state, currentStore, dishById } from '../store.js';
import { api } from '../api.js';
import * as cartLib from '../cart.js';
import { formatMoney, formatPriceShort } from '../format.js';
import { appEl, layerEl, esc, toast, navbar, tabbar, dishImg, stars, animateAdd } from '../ui.js';

export function addDishToCart(dish, selections, qty, silent) {
  if (!dish) return false;
  if (needsDeliveryAddress()) {
    goSelectAddress();
    return false;
  }
  if (dish.onSale === false) {
    toast('商品已下架');
    return false;
  }
  if (dish.soldOut) {
    toast('商品已售罄');
    return false;
  }
  const inCart = cartLib.countDish(cartLib.loadCart(), dish.id);
  const remain = dish.stockRemaining == null ? state.meta.rules.maxQtyPerItem : dish.stockRemaining;
  if (inCart + qty > remain) {
    toast(remain <= inCart ? '已达库存上限（库存 ' + remain + ' 份）' : '库存不足，仅剩 ' + remain + ' 份');
    return false;
  }
  try {
    state.cart = cartLib.addToCart(dish, selections || [], qty || 1);
  } catch (err) {
    toast((err && err.message) || '加入购物车失败');
    return false;
  }
  if (!silent) toast('已加入购物车');
  return true;
}

async function loadAddresses() {
  try {
    const data = await api.listAddresses();
    state.addresses = (data && data.addresses) || [];
  } catch (e) {
    if (!(state.addresses || []).length) state.addresses = [];
  }
  state.addressesReady = true;
}

function needsDeliveryAddress() {
  if (state.deliveryType !== 'delivery') return false;
  const store = currentStore();
  if (!store.supportsDelivery) return false;
  return !(state.addresses || []).length;
}

function goSelectAddress() {
  toast('请先选择收货地址');
  location.hash = '#/address?select=1&from=menu';
}

export async function ensureDeliveryReady() {
  if (state.deliveryType !== 'delivery') return true;
  const store = currentStore();
  if (!store.supportsDelivery) return true;
  if (!state.addressesReady || !(state.addresses || []).length) await loadAddresses();
  if (!needsDeliveryAddress()) return true;
  goSelectAddress();
  return false;
}

function defaultSelectionsMap(dish) {
  const map = {};
  (dish.specGroups || []).forEach(function (g) {
    if ((g.options || []).length) map[g.id] = cartLib.defaultOptionId(g);
  });
  return map;
}

function popupSelectionsArray(popup, dish) {
  const result = [];
  (dish.specGroups || []).forEach(function (g) {
    if (!(g.options || []).length) return;
    result.push({ groupId: g.id, optionId: popup.selections[g.id] || cartLib.defaultOptionId(g) });
  });
  return result;
}

function popupMaxQty(dish, popup) {
  const remain = dish.stockRemaining == null ? state.meta.rules.maxQtyPerItem : dish.stockRemaining;
  const otherSame = cartLib
    .loadCart()
    .filter(function (i) {
      return i.dishId === dish.id && i.key !== cartLib.buildKey(dish.id, cartLib.normalizeSelections(dish, popupSelectionsArray(popup, dish)));
    })
    .reduce(function (s, i) {
      return s + i.qty;
    }, 0);
  return Math.max(1, Math.min(state.meta.rules.maxQtyPerItem, remain - otherSame));
}

function renderSpecPopup() {
  const popup = state.popup;
  if (!popup) return '';
  const dish = dishById(popup.dishId);
  if (!dish) return '';

  const groupsHtml = (dish.specGroups || [])
    .filter(function (g) {
      return (g.options || []).length > 0;
    })
    .map(function (g) {
      const optsHtml = g.options
        .map(function (o) {
          const selected = (popup.selections[g.id] || cartLib.defaultOptionId(g)) === o.id;
          const delta = o.priceDelta > 0 ? '<span class="spec-delta"> +¥' + formatMoney(o.priceDelta) + '</span>' : '';
          return (
            '<button class="spec-option ' +
            (selected ? 'selected' : '') +
            '" data-action="popup-option" data-group="' +
            esc(g.id) +
            '" data-option="' +
            esc(o.id) +
            '">' +
            esc(o.name) +
            delta +
            '</button>'
          );
        })
        .join('');
      return (
        '<div class="spec-group"><div class="spec-group-name">' +
        esc(g.name) +
        '</div><div class="spec-options">' +
        optsHtml +
        '</div></div>'
      );
    })
    .join('');

  let totalText = '0.00';
  try {
    totalText = formatMoney(cartLib.calcUnitPrice(dish, popupSelectionsArray(popup, dish)) * popup.qty);
  } catch (e) {
    totalText = '0.00';
  }

  return (
    '<div class="mask sheet popup-mask" data-action="popup-mask">' +
    '<div class="popup">' +
    '<div class="popup-head">' +
    '<div class="popup-thumb">' +
    dishImg(dish, 'popup-img') +
    '</div>' +
    '<div class="popup-title-box"><div class="popup-name">' +
    esc(dish.name) +
    '</div><div class="popup-desc">' +
    esc(dish.desc) +
    '</div></div>' +
    '<button class="popup-close" data-action="popup-close" aria-label="关闭">×</button>' +
    '</div>' +
    groupsHtml +
    '<div class="popup-qty"><div class="qty-label">数量</div>' +
    '<div class="stepper">' +
    '<button class="step-btn ' +
    (popup.qty <= 1 ? 'disabled' : '') +
    '" data-action="popup-qty" data-delta="-1">−</button>' +
    '<span class="step-num">' +
    popup.qty +
    '</span>' +
    '<button class="step-btn" data-action="popup-qty" data-delta="1">+</button>' +
    '</div></div>' +
    '<div class="popup-footer"><div class="popup-price">合计 <span class="popup-price-num">¥' +
    totalText +
    '</span></div>' +
    '<button class="popup-confirm" data-action="popup-confirm">加入购物车</button></div>' +
    '</div></div>'
  );
}

export function syncPopup() {
  const old = layerEl.querySelector('.popup-mask');
  if (old) old.remove();
  if (state.popup) {
    layerEl.insertAdjacentHTML('beforeend', renderSpecPopup());
  }
}

export function openSpecPopup(dish) {
  if (dish.onSale === false) {
    toast('商品已下架');
    return;
  }
  if (dish.soldOut) {
    toast('商品已售罄');
    return;
  }
  state.popup = { dishId: dish.id, selections: defaultSelectionsMap(dish), qty: 1 };
  syncPopup();
}

export function closePopup() {
  state.popup = null;
  syncPopup();
}

export async function render() {
  if (state.deliveryType === 'delivery' && currentStore().supportsDelivery) {
    await loadAddresses();
    if (needsDeliveryAddress()) {
      goSelectAddress();
      return;
    }
  } else if (!(state.addresses || []).length) {
    loadAddresses();
  }
  cartLib.persistInvalidUnchecked(dishById);
  state.cart = cartLib.loadCart();
  const store = currentStore();
  const rules = state.meta.rules;
  const cats = state.categories;
  if (!state.activeCategoryId || !cats.some((c) => c.id === state.activeCategoryId)) {
    state.activeCategoryId = cats.length ? cats[0].id : '';
  }
  if (!store.supportsDelivery && state.deliveryType === 'delivery') {
    state.deliveryType = 'pickup';
  }
  const active = state.activeCategoryId;
  const cart = state.cart;
  const checked = cartLib.settleableItems(cart, dishById);
  const amounts = cartLib.calcOrderAmounts(checked, state.deliveryType, null, state.dishes);

  const dishes = state.dishes.filter(function (d) {
    return d.categoryId === active;
  });

  const catsHtml = cats
    .map(function (c) {
      return (
        '<button class="cat-item ' +
        (c.id === active ? 'active' : '') +
        '" data-action="select-category" data-id="' +
        esc(c.id) +
        '">' +
        esc(c.name) +
        '</button>'
      );
    })
    .join('');

  const dishesHtml = dishes.length
    ? dishes
        .map(function (d) {
          const disabled = d.onSale === false || d.soldOut;
          const priceFrom = d.hasExtraPrice ? '<span class="price-from"> 起</span>' : '';
          let addBtn;
          if (d.onSale === false) addBtn = '<button class="dish-add soldout" disabled>已下架</button>';
          else if (d.soldOut) addBtn = '<button class="dish-add soldout" disabled>已售罄</button>';
          else {
            addBtn =
              '<button class="dish-add" data-action="dish-add" data-id="' +
              esc(d.id) +
              '" aria-label="加入购物车"><span class="plus" data-icon="plus"></span></button>';
          }
          const cartQty = cartLib.countDish(cart, d.id);
          const badge = d.onSale === false ? '' : d.badge ? '<span class="dish-badge-inline">' + esc(d.badge) + '</span>' : '';
          const tags = (d.tags || [])
            .filter(function (t) {
              return t !== d.badge;
            })
            .slice(0, 2)
            .map(function (t) {
              return '<span class="tag">' + esc(t) + '</span>';
            })
            .join('');
          const lowStock =
            !disabled && d.stockRemaining != null && d.stockRemaining > 0 && d.stockRemaining <= 5
              ? '<span class="tag">仅剩 ' + d.stockRemaining + ' 份</span>'
              : '';
          return (
            '<div class="dish-card ' +
            (disabled ? 'disabled' : '') +
            '" data-action="dish-open" data-id="' +
            esc(d.id) +
            '">' +
            '<div class="dish-thumb">' +
            dishImg(d, 'dish-img') +
            '</div>' +
            '<div class="dish-info">' +
            '<div class="dish-name">' +
            esc(d.name) +
            '</div>' +
            '<div class="dish-desc">' +
            esc(d.desc) +
            '</div>' +
            '<div class="dish-meta">' +
            '<span>月售 ' +
            esc(d.sales || 0) +
            '</span>' +
            stars(d.rating) +
            badge +
            tags +
            lowStock +
            '</div>' +
            '<div class="dish-bottom">' +
            '<div class="dish-price">¥' +
            formatPriceShort(d.unitPriceDefault) +
            priceFrom +
            '</div>' +
            addBtn +
            '</div></div>' +
            (cartQty > 0 ? '<div class="dish-cart-badge">' + cartQty + '</div>' : '') +
            '</div>'
          );
        })
        .join('')
    : '<div class="list-tip">该分类暂无商品</div>';

  const cartBadge = amounts.count > 0 ? '<i class="cart-badge">' + amounts.count + '</i>' : '';
  const barText = '去结算';
  const deliveryDisabled = !store.supportsDelivery;
  // 首页提示与购物车栏小字：与小程序一致（起送差额/配送费/免配送费提示）
  let noticeText = '';
  let noticeError = false;
  if (state.deliveryType === 'pickup') {
    noticeText = '到店自取 · ' + (store.fullName || store.name || '') + ' · 营业 ' + (store.businessHours || '');
  } else if (!store.supportsDelivery) {
    noticeText = '当前门店不支持配送，请切换门店或选择到店自取';
    noticeError = true;
  } else {
    noticeText =
      '外卖配送 · 满 ' + rules.minOrderAmount / 100 + ' 元起送 · 满 ' + rules.freeDeliveryThreshold / 100 + ' 元免配送费';
  }
  let cartTip = '';
  if (amounts.count === 0) cartTip = '购物车是空的，快选几贯寿司吧';
  else if (state.deliveryType === 'delivery' && !store.supportsDelivery) cartTip = '当前门店不支持配送';
  else if (amounts.minOrderShortfall > 0) cartTip = '差 ¥' + formatMoney(amounts.minOrderShortfall) + ' 起送';
  else
    cartTip =
      state.deliveryType === 'delivery'
        ? amounts.deliveryFee
          ? '另需配送费 ¥' + formatMoney(amounts.deliveryFee)
          : '已免配送费'
        : '到店自取免配送费';

  appEl.innerHTML =
    '<main class="menu-page">' +
    '<div class="hero">' +
    '<div class="hero-top"><div>' +
    '<div class="hero-title">' +
    esc(store.name || '') +
    '</div>' +
    '<button class="store-switch hero-sub" data-action="go-hash" data-target="#/stores">' +
    esc(store.branch || '') +
    ' · 切换门店 ›</button>' +
    '</div>' +
    '<div class="type-tabs">' +
    '<button class="type-tab ' +
    (state.deliveryType === 'pickup' ? 'active' : '') +
    '" data-action="menu-delivery-type" data-type="pickup">到店自取</button>' +
    '<button class="type-tab ' +
    (state.deliveryType === 'delivery' ? 'active' : '') +
    (deliveryDisabled ? ' off' : '') +
    '" data-action="menu-delivery-type" data-type="delivery">外卖配送' +
    (deliveryDisabled ? '（本店不支持）' : '') +
    '</button>' +
    '</div></div>' +
    '<button class="search-entry" data-action="menu-search"><span class="search-entry-icon" data-icon="search"></span><span>搜索寿司、刺身、卷物</span></button>' +
    '<div class="notice' + (noticeError ? ' error' : '') + '">' +
    esc(noticeText) +
    '</div>' +
    '<div class="menu-body">' +
    '<aside class="cat-list">' +
    catsHtml +
    '</aside>' +
    '<section class="dish-list">' +
    dishesHtml +
    '<div class="list-tip">— 已经到底啦 —</div>' +
    '</section>' +
    '</div>' +
    '<div class="cart-bar floating-bar">' +
    '<button class="cart-bar-left" data-action="go-cart">' +
    '<span class="cart-icon" data-icon="cart">' +
    '</span>' +
    cartBadge +
    '<span class="cart-total">¥' +
    formatMoney(amounts.totalAmount) +
    '</span><span class="cart-bar-tip">' + esc(cartTip) + '</span>' +
    '</button>' +
    '<button class="cart-bar-btn ' +
    (amounts.count > 0 ? '' : 'disabled') +
    '" data-action="menu-checkout">' +
    barText +
    '</button>' +
    '</div>' +
    '</main>' +
    tabbar('menu');

  syncPopup();
}

export const actions = {
  'menu-search': async function () {
    if (!(await ensureDeliveryReady())) return;
    location.hash = '#/search';
  },
  'select-category': function (el) {
    if (!el.dataset.id || el.dataset.id === state.activeCategoryId) return;
    state.activeCategoryId = el.dataset.id;
    render();
  },
  'menu-delivery-type': function (el) {
    const type = el.dataset.type;
    const store = currentStore();
    if (type === 'delivery' && !store.supportsDelivery) {
      toast('当前门店不支持配送，请切换门店或选择到店自取');
      return;
    }
    if (!type || type === state.deliveryType) return;
    state.deliveryType = type;
    if (type === 'delivery') {
      api
        .listAddresses()
        .then(function (data) {
          state.addresses = (data && data.addresses) || [];
          if (!state.addresses.length) {
            toast('请先选择收货地址');
            location.hash = '#/address?select=1&from=menu';
            return;
          }
          render();
        })
        .catch(function () {
          toast('请先选择收货地址');
          location.hash = '#/address?select=1&from=menu';
        });
      return;
    }
    render();
  },
  'dish-open': async function (el) {
    if (!el.dataset.id) return;
    if (!(await ensureDeliveryReady())) return;
    location.hash = '#/dish/' + encodeURIComponent(el.dataset.id);
  },
  'dish-add': async function (el) {
    if (!(await ensureDeliveryReady())) return;
    const dish = dishById(el.dataset.id);
    if (!dish) return;
    // 与小程序一致：需选规格的商品直接进详情页选规格，不在列表弹规格窗
    if (dish.needsSpecSelection) {
      location.hash = '#/dish/' + encodeURIComponent(dish.id);
      return;
    }
    if (addDishToCart(dish, [], 1)) {
      render();
      animateAdd(document.querySelector('[data-action="dish-add"][data-id="' + dish.id + '"]'));
    }
  },
  'popup-mask': function (el, event) {
    if (event.target === el) closePopup();
  },
  'popup-close': function () {
    closePopup();
  },
  'popup-option': function (el) {
    if (!state.popup) return;
    state.popup.selections[el.dataset.group] = el.dataset.option;
    syncPopup();
  },
  'popup-qty': function (el) {
    if (!state.popup) return;
    const dish = dishById(state.popup.dishId);
    if (!dish) return;
    const max = popupMaxQty(dish, state.popup);
    const next = Math.max(1, Math.min(max, state.popup.qty + Number(el.dataset.delta || 0)));
    if (next === state.popup.qty) {
      if (next >= max) toast('库存不足，仅剩 ' + max + ' 份可加购');
      return;
    }
    state.popup.qty = next;
    syncPopup();
  },
  'popup-confirm': async function () {
    if (!(await ensureDeliveryReady())) return;
    if (!state.popup) return;
    const dish = dishById(state.popup.dishId);
    if (!dish) return;
    if (addDishToCart(dish, popupSelectionsArray(state.popup, dish), state.popup.qty)) {
      closePopup();
      render();
    }
  },
  'go-cart': async function () {
    if (!(await ensureDeliveryReady())) return;
    if (!cartLib.loadCart().length) {
      toast('购物车是空的，先去点餐吧');
      return;
    }
    location.hash = '#/cart';
  },
  'menu-checkout': async function () {
    if (!(await ensureDeliveryReady())) return;
    cartLib.persistInvalidUnchecked(dishById);
    const checked = cartLib.settleableItems(cartLib.loadCart(), dishById);
    if (!checked.length) {
      toast('请先选择商品');
      return;
    }
    if (state.deliveryType === 'delivery' && !(state.addresses || []).length) {
      toast('请先选择收货地址');
      location.hash = '#/address?select=1&from=menu';
      return;
    }
    const amounts = cartLib.calcOrderAmounts(checked, state.deliveryType, null, state.dishes);
    if (!amounts.canCheckout) {
      toast('外卖配送满 ' + formatMoney(state.meta.rules.minOrderAmount) + ' 元起送，还差 ' + formatMoney(amounts.minOrderShortfall) + ' 元');
      return;
    }
    location.hash = '#/checkout';
  },
};