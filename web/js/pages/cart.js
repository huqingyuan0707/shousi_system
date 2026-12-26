// 购物车页：勾选、数量、删除/清空、失效商品标记、优惠券与满减提示、费用明细、去结算
import { state, dishById, ensureCoupons, couponById } from '../store.js';
import * as cartLib from '../cart.js';
import { formatMoney } from '../format.js';
import { appEl, esc, toast, showModal, navbar, dishImg } from '../ui.js';
import { chooseCouponSheet } from './shared.js';

function itemStatus(item, dish) {
  if (!dish || dish.onSale === false) return '商品已下架';
  if (dish.soldOut) return '已售罄';
  if (dish.stockRemaining != null && item.qty > dish.stockRemaining) return '库存不足，仅剩 ' + dish.stockRemaining + ' 份';
  return '';
}

function computeView() {
  const cart = cartLib.loadCart();
  const rows = cart.map(function (item) {
    const dish = dishById(item.dishId);
    const invalid = itemStatus(item, dish);
    return { item: item, dish: dish, invalid: invalid };
  });
  const validKeys = {};
  rows.forEach(function (r) {
    if (!r.invalid) validKeys[r.item.key] = true;
  });
  const validChecked = rows
    .filter(function (r) {
      return !r.invalid && r.item.checked !== false;
    })
    .map(function (r) {
      return r.item;
    });
  // 已勾选的失效商品不计入结算
  let coupon = state.couponId ? couponById(state.couponId) : null;
  if (coupon) {
    const el = cartLib.couponEligibility(coupon, validChecked, state.dishes);
    if (!el.usable) {
      coupon = null;
      state.couponId = null;
    }
  }
  const amounts = cartLib.calcOrderAmounts(validChecked, state.deliveryType, coupon, state.dishes);
  return { rows: rows, validKeys: validKeys, validChecked: validChecked, coupon: coupon, amounts: amounts, allChecked: rows.filter((r) => !r.invalid).length > 0 && rows.filter((r) => !r.invalid).every((r) => r.item.checked !== false) };
}

function couponHint(validChecked) {
  const list = (state.coupons || []).filter(function (c) {
    return c.state === 'available';
  });
  if (!list.length) return '<span class="coupon-hint-muted">暂无可用优惠券</span>';
  const usable = cartLib.eligibleCoupons(list, validChecked, state.dishes);
  if (usable.length) {
    return '<span class="coupon-hint-ok">可用 ' + esc(usable[0].title) + ' · ' + esc(usable[0].scope) + '</span>';
  }
  const goods = cartLib.countQty(validChecked) ? cartLib.calcOrderAmounts(validChecked, state.deliveryType, null, state.dishes).goodsAmount : 0;
  let best = null;
  let bestGap = null;
  list.forEach(function (c) {
    const applicable = cartLib.couponApplicableAmount(validChecked, c, state.dishes);
    const gap = (c.threshold || 0) - applicable;
    if (gap > 0 && (bestGap === null || gap < bestGap)) {
      best = c;
      bestGap = gap;
    }
  });
  if (best) return '<span class="coupon-hint-muted">再买 ¥' + formatMoney(bestGap) + ' 可用「' + esc(best.title) + '」</span>';
  return '<span class="coupon-hint-muted">暂无可用优惠券</span>';
}

export async function render() {
  try {
    await ensureCoupons();
  } catch (e) {
    // 券加载失败不阻断购物车展示
  }
  const view = computeView();
  const { rows, amounts, coupon } = view;

  if (!rows.length) {
    appEl.innerHTML =
      navbar('购物车', '#/menu') +
      '<main class="page cart-page"><div class="empty"><div class="empty-icon" data-icon="cart"></div><div class="empty-text">购物车还是空的</div>' +
      '<a class="empty-btn" href="#/menu">去点餐</a></div></main>';
    return;
  }

  const listHtml = rows
    .map(function (r) {
      const it = r.item;
      const disabled = !!r.invalid;
      const checked = !disabled && it.checked !== false;
      return (
        '<div class="cart-item ' +
        (disabled ? 'invalid' : '') +
        '">' +
        '<button class="check-box ' +
        (checked ? 'checked' : '') +
        '" data-action="cart-toggle" data-key="' +
        esc(it.key) +
        '" ' +
        (disabled ? 'disabled' : '') +
        ' aria-label="选择商品">' +
        (checked ? '✓' : '') +
        '</button>' +
        '<div class="cart-thumb">' +
        dishImg(r.dish || { name: it.name, image: it.image }, 'cart-img') +
        '</div>' +
        '<div class="cart-info">' +
        '<div class="cart-name">' +
        esc(it.name) +
        '</div>' +
        '<div class="cart-spec">' +
        esc(it.specText) +
        '</div>' +
        (r.invalid ? '<div class="invalid-tag">' + esc(r.invalid) + '</div>' : '') +
        '<div class="cart-row">' +
        '<span class="cart-price">¥' +
        formatMoney(it.unitPrice) +
        '</span>' +
        (disabled
          ? '<button class="cart-del-text" data-action="cart-delete" data-key="' + esc(it.key) + '">删除</button>'
          : state.cartManage
          ? '<button class="cart-del-text" data-action="cart-delete" data-key="' + esc(it.key) + '">删除</button>'
          : '<div class="stepper small">' +
            '<button class="step-btn ' +
            (it.qty <= 1 ? '' : '') +
            '" data-action="cart-qty" data-key="' +
            esc(it.key) +
            '" data-delta="-1">−</button>' +
            '<span class="step-num">' +
            it.qty +
            '</span>' +
            '<button class="step-btn" data-action="cart-qty" data-key="' +
            esc(it.key) +
            '" data-delta="1">+</button>' +
            '</div>') +
        '</div></div></div>'
      );
    })
    .join('');

  const canCheckout = amounts.canCheckout && rows.some((r) => !r.invalid && r.item.checked !== false);

  appEl.innerHTML =
    navbar(
      '购物车',
      '#/menu',
      '<div class="nav-right"><button class="link-btn" data-action="cart-toggle-manage">' + (state.cartManage ? '完成' : '管理') + '</button>' +
        (state.cartManage ? '<button class="link-btn danger" data-action="cart-clear">清空</button>' : '') +
        '</div>'
    ) +
    '<main class="page cart-page">' +
    (state.deliveryType === 'delivery'
      ? '<div class="cart-type-tip">当前为「外卖配送」结算，配送费与起送门槛按外卖规则计算，可在结算页切换为到店自取</div>'
      : '<div class="cart-type-tip">当前为「到店自取」结算，免配送费</div>') +
    '<div class="cart-list">' +
    listHtml +
    '</div>' +
    '<div class="coupon-row" data-action="cart-coupon">' +
    '<span class="coupon-row-label">优惠券</span>' +
    '<span class="coupon-row-value">' +
    (coupon
      ? '<span class="coupon-selected">' + esc(coupon.title) + ' -¥' + formatMoney(amounts.couponDiscount) + '</span>'
      : couponHint(view.validChecked)) +
    '</span>' +
    '<span class="arrow">›</span>' +
    '</div>' +
    '<div class="sheet-card fee-card">' +
    '<div class="fee-row"><span>商品金额</span><span>¥' + formatMoney(amounts.goodsAmount) + '</span></div>' +
    '<div class="fee-row"><span>打包费</span><span>¥' + formatMoney(amounts.packingFee) + '</span></div>' +
    '<div class="fee-row"><span>配送费' +
    (amounts.freeDelivery ? '（已满 ' + formatMoney(state.meta.rules.freeDeliveryThreshold) + ' 免配送费）' : '') +
    '</span><span>¥' + formatMoney(amounts.deliveryFee) + '</span></div>' +
    '<div class="fee-row"><span>优惠金额</span><span class="discount">-¥' + formatMoney(amounts.couponDiscount) + '</span></div>' +
    '<div class="fee-row total"><span>合计</span><span>¥' + formatMoney(amounts.totalAmount) + '</span></div>' +
    (amounts.minOrderShortfall > 0
      ? '<div class="min-tip">外卖配送满 ' + formatMoney(state.meta.rules.minOrderAmount) + ' 元起送，还差 ' + formatMoney(amounts.minOrderShortfall) + ' 元</div>'
      : '') +
    '</div>' +
    '<div class="cart-bottom-space"></div>' +
    '</main>' +
    '<div class="cart-bar"><button class="check-all" data-action="cart-toggle-all">' +
    '<span class="check-box ' +
    (view.allChecked ? 'checked' : '') +
    '">' +
    (view.allChecked ? '✓' : '') +
    '</span><span>全选</span></button>' +
    '<div class="cart-bar-total"><span class="cart-bar-label">合计</span><span class="cart-bar-amount">¥' +
    formatMoney(amounts.totalAmount) +
    '</span>' +
    (amounts.couponDiscount > 0 ? '<span class="cart-saved">已优惠 ¥' + formatMoney(amounts.couponDiscount) + '</span>' : '') +
    '</div>' +
    '<button class="cart-bar-btn ' +
    (canCheckout ? '' : 'disabled') +
    '" data-action="cart-checkout">去结算' +
    (amounts.count > 0 ? '(' + amounts.count + ')' : '') +
    '</button></div>';
}

export const actions = {
  'cart-toggle-manage': function () {
    state.cartManage = !state.cartManage;
    render();
  },
  'cart-clear': async function () {
    const ok = await showModal({ title: '清空购物车', content: '确定要清空购物车吗？', confirmText: '清空' });
    if (!ok) return;
    cartLib.clearCart();
    state.couponId = null;
    state.cartManage = false;
    toast('购物车已清空');
    render();
  },
  'cart-toggle': function (el) {
    const key = el.dataset.key;
    const cart = cartLib.loadCart();
    const item = cart.find((i) => i.key === key);
    if (!item) return;
    cartLib.toggleChecked(key, item.checked === false);
    render();
  },
  'cart-toggle-all': function () {
    const view = computeView();
    cartLib.toggleAllChecked(!view.allChecked, view.validKeys);
    render();
  },
  'cart-qty': function (el) {
    const key = el.dataset.key;
    const delta = Number(el.dataset.delta || 0);
    const cart = cartLib.loadCart();
    const item = cart.find((i) => i.key === key);
    if (!item) return;
    const next = item.qty + delta;
    const dish = dishById(item.dishId);
    if (next <= 0) {
      showModal({ title: '删除商品', content: '数量减少为 0，是否删除「' + item.name + '」？', confirmText: '删除' }).then(function (ok) {
        if (ok) cartLib.removeCartItem(key);
        render();
      });
      return;
    }
    if (dish && dish.stockRemaining != null && next > dish.stockRemaining) {
      toast('库存不足，仅剩 ' + dish.stockRemaining + ' 份');
      return;
    }
    if (next > state.meta.rules.maxQtyPerItem) {
      toast('单个商品最多购买 ' + state.meta.rules.maxQtyPerItem + ' 份');
      return;
    }
    cartLib.setCartQty(key, next);
    render();
  },
  'cart-delete': async function (el) {
    const key = el.dataset.key;
    const cart = cartLib.loadCart();
    const item = cart.find((i) => i.key === key);
    if (!item) return;
    const ok = await showModal({ title: '删除商品', content: '确定要删除「' + item.name + '」吗？', confirmText: '删除' });
    if (!ok) return;
    cartLib.removeCartItem(key);
    toast('已删除');
    render();
  },
  'cart-coupon': async function () {
    await ensureCoupons();
    const picked = await chooseCouponSheet(state.couponId || '');
    if (picked === null) return;
    state.couponId = picked || null;
    render();
  },
  'cart-checkout': function () {
    const view = computeView();
    if (!view.validChecked.length) {
      toast('请先选择要结算的商品');
      return;
    }
    if (view.amounts.minOrderShortfall > 0) {
      toast('外卖配送满 ' + formatMoney(state.meta.rules.minOrderAmount) + ' 元起送，还差 ' + formatMoney(view.amounts.minOrderShortfall) + ' 元');
      return;
    }
    location.hash = '#/checkout';
  },
};