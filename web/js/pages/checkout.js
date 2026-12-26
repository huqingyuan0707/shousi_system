// 确认订单页：取餐/配送信息、时间选择、商品清单、备注、优惠券、费用明细、支付方式、提交订单（防重复提交）
import { api } from '../api.js';
import { state, currentStore, dishById, ensureCoupons, couponById } from '../store.js';
import * as cartLib from '../cart.js';
import { formatMoney, genTimeSlots, isOpenNow } from '../format.js';
import { appEl, esc, toast, navbar, dishImg } from '../ui.js';
import { chooseCouponSheet } from './shared.js';

function checkedCheckoutItems() {
  return cartLib.checkedItems(cartLib.loadCart()).map(function (it) {
    const d = dishById(it.dishId);
    return { item: it, invalid: cartLib.itemInvalidText(it, d) };
  });
}

function validCheckedItems() {
  return checkedCheckoutItems()
    .filter(function (row) {
      return !row.invalid;
    })
    .map(function (row) {
      return row.item;
    });
}

function invalidCheckedItems() {
  return checkedCheckoutItems().filter(function (row) {
    return !!row.invalid;
  });
}

function currentAddress() {
  const list = state.addresses || [];
  if (!list.length) return null;
  if (state.selectedAddressId) {
    const found = list.find((a) => a.id === state.selectedAddressId);
    if (found) return found;
  }
  return list.find((a) => a.isDefault) || list[0];
}

// 登录守卫（与小程序一致）：未登录跳转登录页并回跳结算页
function guardLogin() {
  if (state.user) return true;
  toast('请先登录后结算');
  location.hash = '#/login?redirect=checkout';
  return false;
}

export async function render() {
  if (!guardLogin()) return;
  try {
    await ensureCoupons();
  } catch (e) {
    // 忽略券加载失败
  }
  state.addresses = await api
    .listAddresses()
    .then(function (data) {
      return (data && data.addresses) || [];
    })
    .catch(function () {
      return state.addresses || [];
    });
  const store = currentStore();
  if (!store.supportsDelivery && state.deliveryType === 'delivery') {
    state.deliveryType = 'pickup';
  }
  const checkoutRows = checkedCheckoutItems();
  const items = validCheckedItems();
  if (!checkoutRows.length) {
    appEl.innerHTML =
      navbar('确认订单', '#/cart') +
      '<main class="page"><div class="empty"><div class="empty-icon" data-icon="cart"></div><div class="empty-text">还没有选择要结算的商品</div>' +
      '<a class="empty-btn" href="#/menu">去点餐</a></div></main>';
    return;
  }
  let coupon = state.couponId ? couponById(state.couponId) : null;
  if (coupon && !cartLib.couponEligibility(coupon, items, state.dishes).usable) coupon = null;
  if (!coupon) state.couponId = null;
  const amounts = cartLib.calcOrderAmounts(items, state.deliveryType, coupon, state.dishes);
  const isDelivery = state.deliveryType === 'delivery';
  const address = currentAddress();
  // 时段按营业时间与当前时刻动态生成（与小程序同一算法）；已选时段失效时回落到首项
  const timeSlots = genTimeSlots(store, state.deliveryType);
  if (isDelivery) {
    if (timeSlots.indexOf(state.deliveryTime) < 0) state.deliveryTime = timeSlots[0];
  } else if (state.pickupTime && timeSlots.indexOf(state.pickupTime) < 0) {
    state.pickupTime = '';
  }
  const currentTime = isDelivery ? state.deliveryTime : state.pickupTime;

  const contactHtml = isDelivery
    ? '<div class="sheet-card" data-action="checkout-address">' +
      (address
        ? '<div class="addr-main"><div class="addr-line"><span class="addr-name">' + esc(address.name) + '</span><span class="addr-phone">' + esc(address.phone) + '</span>' +
          (address.isDefault ? '<span class="tag red">默认</span>' : '') + '</div>' +
          '<div class="addr-detail">' + esc(address.detail) + '</div></div><span class="arrow">›</span>'
        : '<div class="addr-empty">请先选择收货地址</div><span class="arrow">›</span>') +
      '</div>'
    : '<div class="sheet-card" data-action="checkout-store">' +
      '<div class="addr-main"><div class="addr-line"><span class="addr-name">' + esc(store.fullName || store.name) + '</span><span class="tag">到店自取</span></div>' +
      '<div class="addr-detail">' + esc(store.address) + '</div>' +
      '<div class="addr-detail">电话：' + esc(store.phone) + ' · 营业时间 ' + esc(store.businessHours) + '</div></div><span class="arrow">›</span>' +
      '</div>' +
      '<div class="contact-fields">' +
      '<input id="pickup-contact-name" class="input" type="text" maxlength="20" placeholder="联系人姓名（选填，默认 食客）" value="' + esc(state.pickupContactName || '') + '" />' +
      '<input id="pickup-contact-phone" class="input" type="tel" maxlength="11" placeholder="联系手机号（选填）" value="' + esc(state.pickupContactPhone || '') + '" />' +
      '</div>';

  const slotsHtml = timeSlots
    .map(function (t) {
      return (
        '<button class="slot ' +
        (currentTime === t ? 'active' : '') +
        '" data-action="checkout-time" data-time="' +
        esc(t) +
        '">' +
        esc(t) +
        '</button>'
      );
    })
    .join('');

  const itemsHtml = checkoutRows
    .map(function (row) {
      const it = row.item;
      const dish = dishById(it.dishId) || { name: it.name, image: it.image };
      return (
        '<div class="co-item' + (row.invalid ? ' invalid' : '') + '">' +
        dishImg(dish, 'co-img') +
        '<div class="co-info"><div class="co-name">' + esc(it.name) + '</div><div class="co-spec">' + esc(it.specText) + '</div>' +
        (it.qty > 1 ? '<div class="co-spec">数量 ×' + it.qty + '</div>' : '') +
        (row.invalid ? '<div class="invalid-tag">' + esc(row.invalid) + '</div>' : '') +
        '</div><div class="co-price">¥' + formatMoney(it.unitPrice * it.qty) + '</div></div>'
      );
    })
    .join('');

  const channelsHtml = (state.meta.payChannels || [])
    .map(function (c) {
      const icon = '<span data-icon="wallet"></span>';
      return (
        '<button class="pay-item ' +
        (state.payChannel === c.id ? 'active' : '') +
        '" data-action="checkout-pay-channel" data-id="' +
        esc(c.id) +
        '">' +
        '<span>' +
        icon +
        ' ' +
        esc(c.name) +
        '</span><span class="radio">' +
        (state.payChannel === c.id ? '●' : '○') +
        '</span></button>'
      );
    })
    .join('');

  const couponEl = coupon ? cartLib.couponEligibility(coupon, items, state.dishes) : null;
  const showSimulateFail = !!(state.meta.payConfig && state.meta.payConfig.showSimulateFail);
  const demoHtml = showSimulateFail
    ? '<div class="demo-box"><div class="demo-title">演示开关</div><div class="demo-actions">' +
      '<button class="demo-btn ' + (state.simulateFailNext ? 'active' : '') + '" data-action="checkout-toggle-fail">' + (state.simulateFailNext ? '下次支付将模拟失败（点击关闭）' : '模拟下次支付失败') + '</button>' +
      '</div><div class="demo-tip">用于演示「支付失败 → 重新支付」异常流程，开启后仅本次支付失败。</div></div>'
    : '';

  appEl.innerHTML =
    navbar('确认订单', '#/cart') +
    '<main class="page checkout-page">' +
    '<div class="type-tabs sheet-tabs">' +
    '<button class="type-tab ' + (!isDelivery ? 'active' : '') + '" data-action="checkout-type" data-type="pickup">到店自取</button>' +
    '<button class="type-tab ' + (isDelivery ? 'active' : '') + (store.supportsDelivery ? '' : ' off') + '" data-action="checkout-type" data-type="delivery">外卖配送' + (store.supportsDelivery ? '' : '（本店不支持）') + '</button>' +
    '</div>' +
    '<div class="section-gap-small"></div>' +
    contactHtml +
    '<div class="sheet-card time-card"><div class="card-title">' + (isDelivery ? '配送时间' : '取餐时间') + '<span class="required-hint">必选</span></div><div class="slot-list">' + slotsHtml + '</div></div>' +
    '<div class="sheet-card"><div class="card-title">商品清单</div>' + itemsHtml + '</div>' +
    '<div class="sheet-card"><div class="card-title">订单备注</div>' +
    '<textarea id="checkout-remark" class="textarea" maxlength="100" placeholder="口味偏好、忌口等（选填，100 字以内）">' + esc(state.checkoutRemark || '') + '</textarea></div>' +
    '<div class="sheet-card coupon-row" data-action="checkout-coupon">' +
    '<span class="coupon-row-label">优惠券</span><span class="coupon-row-value">' +
    (coupon
      ? '<span class="coupon-selected">' + esc(coupon.title) + ' -¥' + formatMoney(amounts.couponDiscount) + '</span>'
      : '<span class="coupon-hint-muted">' + (state.coupons || []).filter((c) => c.state === 'available').length + ' 张可用，点击选择</span>') +
    '</span><span class="arrow">›</span></div>' +
    '<div class="sheet-card">' +
    '<div class="fee-row"><span>商品小计</span><span>¥' + formatMoney(amounts.goodsAmount) + '</span></div>' +
    '<div class="fee-row"><span>打包费</span><span>¥' + formatMoney(amounts.packingFee) + '</span></div>' +
    '<div class="fee-row"><span>配送费' + (amounts.freeDelivery ? '（已免）' : '') + '</span><span>¥' + formatMoney(amounts.deliveryFee) + '</span></div>' +
    '<div class="fee-row"><span>优惠金额' + (couponEl && couponEl.usable ? '' : '') + '</span><span class="discount">-¥' + formatMoney(amounts.couponDiscount) + '</span></div>' +
    '<div class="fee-row total"><span>合计</span><span>¥' + formatMoney(amounts.totalAmount) + '</span></div>' +
    (amounts.minOrderShortfall > 0 ? '<div class="min-tip">外卖配送满 ' + formatMoney(state.meta.rules.minOrderAmount) + ' 元起送，还差 ' + formatMoney(amounts.minOrderShortfall) + ' 元</div>' : '') +
    '</div>' +
    '<div class="sheet-card"><div class="card-title">支付方式<span class="required-hint">必选</span></div>' + channelsHtml +
    demoHtml + '</div>' +
    '<div class="cart-bottom-space"></div>' +
    '</main>' +
    '<div class="cart-bar submit-bar">' +
    '<div class="cart-bar-total"><span class="cart-bar-label">实付</span><span class="cart-bar-amount">¥' + formatMoney(amounts.totalAmount) + '</span>' +
    (amounts.couponDiscount > 0 ? '<span class="cart-saved">已优惠 ¥' + formatMoney(amounts.couponDiscount) + '</span>' : '') + '</div>' +
    '<button class="cart-bar-btn ' + (state.submitting ? 'disabled loading' : '') + '" data-action="checkout-submit">' + (state.submitting ? '提交中…' : '提交订单') + '</button>' +
    '</div>';
}

async function doPay(order) {
  const simulateFail = !!state.simulateFailNext;
  state.simulateFailNext = false;
  try {
    await api.payOrder(order.orderNo, state.payChannel || 'wechat', simulateFail);
    location.hash = '#/pay-result/' + encodeURIComponent(order.orderNo);
  } catch (err) {
    location.hash = '#/pay-result/' + encodeURIComponent(order.orderNo) + '?fail=1&reason=' + encodeURIComponent((err && err.message) || '支付失败');
  }
}

async function submit() {
  if (state.submitting) return;
  if (!guardLogin()) return;
  const invalidRows = invalidCheckedItems();
  if (invalidRows.length) {
    toast(invalidRows[0].item.name + ' ' + invalidRows[0].invalid + '，请返回购物车调整');
    return;
  }
  const items = validCheckedItems();
  if (!items.length) {
    toast('请先选择要结算的商品');
    return;
  }
  const isDelivery = state.deliveryType === 'delivery';
  const store = currentStore();
  // 营业时间校验（与小程序一致）：打烊门店不可下单
  if (!isOpenNow(store)) {
    toast('门店已打烊（营业时间 ' + store.businessHours + '），请稍后再下单');
    return;
  }
  const address = currentAddress();
  if (isDelivery) {
    if (!address) {
      toast('请先选择收货地址');
      return;
    }
  } else {
    if (!state.pickupTime) {
      toast('请选择取餐时间');
      return;
    }
  }
  const coupon = state.couponId ? couponById(state.couponId) : null;
  if (coupon) {
    const el = cartLib.couponEligibility(coupon, items, state.dishes);
    if (!el.usable) {
      state.couponId = null;
      toast('优惠券不可用：' + el.reason);
      render();
      return;
    }
  }
  if (!state.payChannel) {
    toast('请选择支付方式');
    return;
  }
  const amounts = cartLib.calcOrderAmounts(items, state.deliveryType, coupon, state.dishes);
  if (amounts.minOrderShortfall > 0) {
    toast('外卖配送满 ' + formatMoney(state.meta.rules.minOrderAmount) + ' 元起送，还差 ' + formatMoney(amounts.minOrderShortfall) + ' 元');
    return;
  }

  state.submitting = true;
  render();
  try {
    const body = {
      cart: items.map(function (it) {
        return {
          dishId: it.dishId,
          selections: (it.selections || []).map(function (s) {
            return { groupId: s.groupId, optionId: s.optionId };
          }),
          qty: it.qty,
        };
      }),
      deliveryType: state.deliveryType,
      storeId: store.id,
      remark: state.checkoutRemark || '',
      couponId: state.couponId || null,
    };
    if (isDelivery) {
      body.address = { name: address.name, phone: address.phone, detail: address.detail };
      body.deliveryTime = state.deliveryTime;
    } else {
      body.contact = { name: state.pickupContactName || '', phone: state.pickupContactPhone || '' };
      body.pickupTime = state.pickupTime;
    }
    const order = await api.createOrder(body);
    // 下单成功后：从购物车移除已结算商品，清空本次优惠券与备注
    cartLib.removeCheckedItems();
    state.couponId = null;
    state.checkoutRemark = '';
    state.submitting = false;

    // 与小程序一致：下单后直接发起支付，失败进入支付结果页重试（订单保留在待付款）
    await doPay(order);
  } catch (err) {
    state.submitting = false;
    toast((err && err.message) || '提交订单失败，请重试');
    render();
  }
}

export const actions = {
  'checkout-type': function (el) {
    const type = el.dataset.type;
    const store = currentStore();
    if (type === 'delivery' && !store.supportsDelivery) {
      toast('当前门店不支持配送，请切换门店或选择到店自取');
      return;
    }
    if (!type || type === state.deliveryType) return;
    state.deliveryType = type;
    render();
  },
  'checkout-address': function () {
    state.addressSelectMode = true;
    location.hash = '#/address?select=1';
  },
  'checkout-store': function () {
    location.hash = '#/stores';
  },
  'checkout-time': function (el) {
    if (!el.dataset.time) return;
    if (state.deliveryType === 'delivery') state.deliveryTime = el.dataset.time;
    else state.pickupTime = el.dataset.time;
    render();
  },
  'checkout-coupon': async function () {
    await ensureCoupons();
    const picked = await chooseCouponSheet(state.couponId || '');
    if (picked === null) return;
    state.couponId = picked || null;
    render();
  },
  'checkout-pay-channel': function (el) {
    if (!el.dataset.id) return;
    state.payChannel = el.dataset.id;
    render();
  },
  'checkout-toggle-fail': function () {
    state.simulateFailNext = !state.simulateFailNext;
    render();
  },
  'checkout-submit': function () {
    submit();
  },
};

export function onInput(event) {
  const t = event.target;
  if (!t || !t.id) return;
  if (t.id === 'checkout-remark') state.checkoutRemark = t.value;
  else if (t.id === 'pickup-contact-name') state.pickupContactName = t.value;
  else if (t.id === 'pickup-contact-phone') state.pickupContactPhone = t.value;
}