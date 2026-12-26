// 商品详情页：大图、收藏/分享、食材介绍、规格选择、备注选择、数量、加入购物车 / 立即下单
import { api } from '../api.js';
import { state, dishById, refreshMenu } from '../store.js';
import * as cartLib from '../cart.js';
import { formatMoney, formatPriceShort } from '../format.js';
import { appEl, esc, toast, dishImg, stars, animateAdd } from '../ui.js';
import { icon } from '../icons.js';
import { addDishToCart, ensureDeliveryReady } from './menu.js';

let page = { dishId: '', selections: {}, qty: 1 };

function requiredGroups(dish) {
  return (dish.specGroups || []).filter(function (g) {
    return g.id !== 'note' && g.required !== false && (g.options || []).length > 1;
  });
}

function selectedOption(dish, group) {
  const picked = page.selections[group.id];
  if (picked) return picked;
  if (group.id === 'note') return cartLib.defaultOptionId(group);
  if ((group.options || []).length === 1) return group.options[0].id;
  return null;
}

function collectSelections(dish) {
  const result = [];
  (dish.specGroups || []).forEach(function (g) {
    if (!(g.options || []).length) return;
    const id = selectedOption(dish, g);
    if (id) result.push({ groupId: g.id, optionId: id });
  });
  return result;
}

function missingGroup(dish) {
  const groups = requiredGroups(dish);
  for (let i = 0; i < groups.length; i++) {
    if (!page.selections[groups[i].id]) return groups[i];
  }
  return null;
}

function maxQty(dish) {
  const remain = dish.stockRemaining == null ? state.meta.rules.maxQtyPerItem : dish.stockRemaining;
  const inCart = cartLib.countDish(cartLib.loadCart(), dish.id);
  return Math.max(1, Math.min(state.meta.rules.maxQtyPerItem, remain - inCart));
}

export function render(route) {
  const dish = dishById(route.params[0]);
  if (!dish) {
    appEl.innerHTML =
      '<div class="empty"><div class="empty-icon" data-icon="utensils"></div><div class="empty-text">商品不存在或已下架</div>' +
      '<a class="empty-btn" href="#/menu">返回点单</a></div>';
    return;
  }
  if (page.dishId !== dish.id) {
    page = { dishId: dish.id, selections: {}, qty: 1 };
  }
  const disabled = dish.onSale === false || dish.soldOut;
  const isFav = state.favorites.indexOf(dish.id) >= 0;
  const selections = collectSelections(dish);
  let unitPrice = dish.unitPriceDefault;
  try {
    unitPrice = cartLib.calcUnitPrice(dish, selections);
  } catch (e) {
    unitPrice = dish.unitPriceDefault;
  }
  const priceText = formatPriceShort(unitPrice);
  const showFrom = dish.hasExtraPrice && !!missingGroup(dish);
  const max = maxQty(dish);

  const groupsHtml = (dish.specGroups || [])
    .filter(function (g) {
      return (g.options || []).length > 0;
    })
    .map(function (g) {
      const isNote = g.id === 'note';
      const current = selectedOption(dish, g);
      const opts = g.options
        .map(function (o) {
          const selected = current === o.id;
          const delta = o.priceDelta > 0 ? '<span class="spec-delta"> +¥' + formatMoney(o.priceDelta) + '</span>' : '';
          return (
            '<button class="spec-option ' +
            (selected ? 'selected' : '') +
            '" data-action="dish-option" data-group="' +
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
      const requiredMark = !isNote && g.options.length > 1 ? '<span class="required">必选</span>' : '<span class="optional">选填</span>';
      return (
        '<div class="spec-group"><div class="spec-group-name">' +
        esc(g.name) +
        requiredMark +
        '</div><div class="spec-options">' +
        opts +
        '</div></div>'
      );
    })
    .join('');

  const tagsHtml = (dish.tags || [])
    .filter(function (t) {
      return t !== dish.badge;
    })
    .map(function (t) {
      return '<span class="tag">' + esc(t) + '</span>';
    })
    .join('');

  let footHtml;
  if (dish.onSale === false) {
    footHtml = '<div class="dish-foot"><button class="foot-btn disabled" disabled>商品已下架</button></div>';
  } else if (dish.soldOut) {
    footHtml = '<div class="dish-foot"><button class="foot-btn disabled" disabled>已售罄</button></div>';
  } else {
    footHtml =
      '<div class="dish-foot">' +
      '<button class="btn ghost" data-action="dish-add-cart">加入购物车</button>' +
      '<button class="btn primary" data-action="dish-buy-now">立即下单</button>' +
      '</div>';
  }

  appEl.innerHTML =
    '<div class="dish-hero">' +
    dishImg(dish, 'detail-img') +
    '<button class="hero-back" data-action="go-back" data-target="#/menu" aria-label="返回">' + icon('chevron-left') + '</button>' +
    '<div class="hero-actions">' +
    '<button class="hero-fav ' +
    (isFav ? 'active' : '') +
    '" data-action="dish-fav" aria-label="收藏">' +
    icon(isFav ? 'heart-fill' : 'heart') +
    '</button>' +
    '<button class="hero-share" data-action="dish-share" aria-label="分享">' +
    icon('share') +
    '</button>' +
    '</div>' +
    '</div>' +
    '<main class="page detail-page">' +
    '<div class="section">' +
    '<div class="detail-name">' +
    esc(dish.name) +
    '</div>' +
    '<div class="detail-price">¥' +
    formatPriceShort(dish.price) +
    (dish.priceUnit ? '<span class="price-unit">/' + esc(dish.priceUnit) + '</span>' : '') +
    '</div>' +
    '<div class="detail-meta">' +
    '<span>月售 ' +
    esc(dish.sales || 0) +
    '</span>' +
    stars(dish.rating) +
    (dish.badge ? '<span class="dish-badge-inline">' + esc(dish.badge) + '</span>' : '') +
    '</div>' +
    '<div class="detail-desc">' +
    esc(dish.detailDesc || dish.desc) +
    '</div>' +
    (tagsHtml ? '<div class="detail-tags">' + tagsHtml + '</div>' : '') +
    '</div>' +
    (dish.ingredients
      ? '<div class="section"><div class="section-title">食材介绍</div><div class="detail-desc">' + esc(dish.ingredients) + '</div></div>'
      : '') +
    '<div class="section"><div class="section-title">规格与备注</div>' +
    groupsHtml +
    '<div class="popup-qty"><div class="qty-label">数量</div>' +
    '<div class="stepper">' +
    '<button class="step-btn ' +
    (page.qty <= 1 ? 'disabled' : '') +
    '" data-action="dish-qty" data-delta="-1">−</button>' +
    '<span class="step-num">' +
    page.qty +
    '</span>' +
    '<button class="step-btn ' +
    (page.qty >= max ? 'disabled' : '') +
    '" data-action="dish-qty" data-delta="1">+</button>' +
    '</div></div>' +
    '</div>' +
    '</main>' +
    footHtml;
}

function beforeAdd(dish) {
  if (dish.onSale === false) {
    toast('商品已下架');
    return false;
  }
  if (dish.soldOut) {
    toast('商品已售罄');
    return false;
  }
  const missing = missingGroup(dish);
  if (missing) {
    toast('请选择' + missing.name);
    return false;
  }
  return true;
}

export const actions = {
  'dish-option': function (el) {
    page.selections[el.dataset.group] = el.dataset.option;
    render({ params: [page.dishId] });
  },
  'dish-qty': function (el) {
    const dish = dishById(page.dishId);
    if (!dish) return;
    const max = maxQty(dish);
    const next = Math.max(1, Math.min(max, page.qty + Number(el.dataset.delta || 0)));
    if (next === page.qty) {
      if (next >= max) toast('库存不足，仅剩 ' + max + ' 份可加购');
      return;
    }
    page.qty = next;
    render({ params: [page.dishId] });
  },
  'dish-add-cart': async function () {
    if (!(await ensureDeliveryReady())) return;
    const dish = dishById(page.dishId);
    if (!dish || !beforeAdd(dish)) return;
    if (addDishToCart(dish, collectSelections(dish), page.qty)) {
      page.qty = 1;
      render({ params: [page.dishId] });
      animateAdd(document.querySelector('[data-action="dish-add-cart"]'));
    }
  },
  'dish-buy-now': async function () {
    if (!(await ensureDeliveryReady())) return;
    const dish = dishById(page.dishId);
    if (!dish || !beforeAdd(dish)) return;
    if (addDishToCart(dish, collectSelections(dish), page.qty, true)) {
      page.qty = 1;
      location.hash = '#/checkout';
    }
  },
  'dish-fav': async function () {
    const dish = dishById(page.dishId);
    if (!dish) return;
    const isFav = state.favorites.indexOf(dish.id) >= 0;
    try {
      const data = isFav ? await api.removeFavorite(dish.id) : await api.addFavorite(dish.id);
      state.favorites = data.favorites || [];
      await refreshMenu();
      toast(isFav ? '已取消收藏' : '已收藏');
      render({ params: [page.dishId] });
    } catch (err) {
      toast((err && err.message) || '操作失败');
    }
  },
  'dish-share': async function () {
    const dish = dishById(page.dishId);
    if (!dish) return;
    const url = location.origin + location.pathname + '#/dish/' + encodeURIComponent(dish.id);
    if (navigator.share) {
      try {
        await navigator.share({ title: dish.name, text: dish.desc, url: url });
        return;
      } catch (e) {
        // 用户取消分享则继续走复制链接
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast('商品链接已复制，快去分享吧');
    } catch (e) {
      toast('复制失败，请手动复制地址栏链接');
    }
  },
};