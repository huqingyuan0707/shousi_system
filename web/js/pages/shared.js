// 共享页面逻辑：再次下单、取餐码弹窗、联系商家、优惠券选择弹层
import { state, dishById, currentStore, payChannelName } from '../store.js';
import * as cartLib from '../cart.js';
import { formatMoney } from '../format.js';
import { esc, toast, showModal, showSheet } from '../ui.js';

// 再次下单：把历史订单商品按当前菜单重新加入购物车（已下架/售罄/不存在跳过，
// 数量按剩余库存与购物车已有数量封顶，与小程序 cartService.reorderFromOrder 一致）
export function reorder(order) {
  if (!order || !Array.isArray(order.items)) return { added: 0, skipped: 0 };
  let added = 0;
  let skipped = 0;
  order.items.forEach(function (item) {
    const dish = dishById(item.dishId);
    if (!dish || dish.onSale === false || dish.soldOut) {
      skipped += 1;
      return;
    }
    const remain = dish.stockRemaining == null ? Infinity : dish.stockRemaining;
    const inCart = cartLib.countDish(cartLib.loadCart(), dish.id);
    const available = Math.min(item.qty || 1, remain - inCart);
    if (available <= 0) {
      skipped += 1;
      return;
    }
    try {
      cartLib.addToCart(dish, item.selections || [], available);
      added += 1;
    } catch (err) {
      skipped += 1;
    }
  });
  state.cart = cartLib.loadCart();
  if (added === 0) {
    toast('订单中的商品暂不可售，请重新选择商品');
  } else if (skipped > 0) {
    toast('部分商品已售罄或下架，已加入其余商品');
  } else {
    toast('已重新加入购物车');
  }
  return { added, skipped };
}

export function showPickupCode(order) {
  if (!order || !order.pickupCode) {
    toast('取餐码将在支付后生成');
    return;
  }
  showModal({
    title: '取餐码',
    content: '取餐码：' + order.pickupCode + '\n订单号：' + order.orderNo + '\n请到店出示取餐码取餐',
    confirmText: '我知道了',
    hideCancel: true,
  });
}

export function contactMerchant(order) {
  const store = currentStore();
  const name = (order && order.storeName) || store.fullName || store.name || '';
  const phone = (order && order.pickupStore && order.pickupStore.phone) || store.phone || '';
  showModal({
    title: '联系商家',
    content: name + '\n电话：' + phone + '\n营业时间：' + (store.businessHours || ''),
    confirmText: '我知道了',
    hideCancel: true,
  });
}

// 优惠券选择弹层：items = state.coupons；不可用券置灰并显示原因；返回 Promise<string|null>（'' 表示不使用，null 表示关闭未选）
export function chooseCouponSheet(currentId) {
  return new Promise(function (resolve) {
    let done = false;
    let sheet = null;
    const list = (state.coupons || []).slice().sort(function (a, b) {
      return (b.amount || 0) - (a.amount || 0);
    });
    // 可用性按有效已勾选商品计算（失效商品不计入，与购物车/结算页口径一致）
    const validItems = cartLib.checkedItems(cartLib.loadCart()).filter(function (it) {
      const d = dishById(it.dishId);
      return d && d.onSale !== false && !d.soldOut && !(d.stockRemaining != null && it.qty > d.stockRemaining);
    });
    const html =
      '<div class="sheet-head"><span>选择优惠券</span><button class="sheet-close" data-sheet="close">×</button></div>' +
      '<div class="coupon-sheet-list">' +
      list
        .map(function (c) {
          const el = cartLib.couponEligibility(c, validItems, state.dishes);
          const active = currentId === c.id;
          return (
            '<button class="coupon-card small ' +
            (el.usable ? '' : 'disabled') +
            (active ? ' active' : '') +
            '" data-sheet-coupon="' +
            esc(c.id) +
            '" ' +
            (el.usable ? '' : 'disabled') +
            '>' +
            '<div class="coupon-amount">¥' + (c.amount / 100) + '</div>' +
            '<div class="coupon-info"><div class="coupon-title">' + esc(c.title) + '</div>' +
            '<div class="coupon-sub">' + esc(c.scope) + ' · ' + esc(c.thresholdText) + ' · 有效期至 ' + esc(c.validUntil) + '</div>' +
            '<div class="coupon-reason">' + (el.usable ? (active ? '已选择' : '可使用') : esc(el.reason)) + '</div></div>' +
            (active ? '<span class="coupon-check">✓</span>' : '') +
            '</button>'
          );
        })
        .join('') +
      '</div>' +
      '<div class="sheet-foot"><button class="btn ghost" data-sheet-coupon="">不使用优惠券</button></div>';

    function finish(value) {
      if (done) return;
      done = true;
      resolve(value);
      if (sheet) sheet.close();
    }

    sheet = showSheet(html, function () {
      finish(currentId || null);
    });
    sheet.el.addEventListener('click', function (e) {
      const closeBtn = e.target.closest('[data-sheet="close"]');
      if (closeBtn) {
        finish(currentId || null);
        return;
      }
      const btn = e.target.closest('[data-sheet-coupon]');
      if (!btn || btn.disabled || done) return;
      const id = btn.dataset.sheetCoupon;
      done = true;
      resolve(id);
      sheet.close();
    });
  });
}

export function payChannelText(order) {
  if (!order) return '';
  return payChannelName(order.payChannel || '');
}