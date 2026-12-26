const cartService = require('../../services/cart-service');
const menuService = require('../../services/menu-service');
const couponService = require('../../services/coupon-service');
const storeService = require('../../services/store-service');
const addressService = require('../../services/address-service');
const orderService = require('../../services/order-service');
const userService = require('../../services/user-service');
const storage = require('../../services/storage');
const { calcOrderAmounts, couponEligibility } = require('../../utils/pricing');
const { formatMoney } = require('../../utils/format');
const ui = require('../../utils/ui');
const { RULES, TIME_SLOTS, PAY_CHANNELS, PAY_CONFIG, isOpenNow, genTimeSlots } = require('../../config/rules');

const COUPON_KEY = 'shousi:cartCoupon:v1';
const PHONE_RE = /^1[3-9]\d{9}$/;

function decorateChannel(list, selectedId) {
  return PAY_CHANNELS.map((c) => ({
    id: c.id,
    name: c.name,
    icon: c.id === 'wechat' ? '💚' : '💙',
    selected: c.id === selectedId
  }));
}

Page({
  data: {
    deliveryType: 'delivery',
    store: null,
    deliverySupported: true,
    address: null,
    contact: { name: '食客', phone: '' },
    pickupTime: '',
    deliveryTime: '',
    pickupSlots: [],
    deliverySlots: [],
    items: [],
    remark: '',
    remarkCount: 0,
    couponId: '',
    couponText: '选择优惠券',
    couponHint: '',
    goodsAmountText: '0.00',
    packingFeeText: '0.00',
    deliveryFeeText: '0.00',
    couponDiscountText: '0.00',
    totalText: '0.00',
    totalFen: 0,
    payChannels: [],
    payChannelId: 'wechat',
    payChannelName: '微信支付',
    simulateFail: false,
    showSimulateFail: PAY_CONFIG.showSimulateFail,
    submitting: false,
    submitText: '提交订单',
    couponSheetVisible: false,
    couponOptions: [],
    itemsEmpty: false
  },

  onLoad() {
    this.guardLogin();
  },

  // 登录守卫：未登录时记录回跳目标并跳转登录页，登录成功后经 navigateBack 返回本页
  guardLogin() {
    if (userService.getUser()) return true;
    const app = getApp();
    if (app && app.globalData) app.globalData.loginRedirect = '/pages/checkout/checkout';
    ui.toast('请先登录后结算');
    wx.navigateTo({ url: '/pages/login/login' });
    return false;
  },

  onShow() {
    const app = getApp();
    if (app && app.globalData && app.globalData.pendingAddress) {
      const addr = addressService.getAddress(app.globalData.pendingAddress.id) || app.globalData.pendingAddress;
      app.globalData.pendingAddress = null;
      this.setData({ address: addr });
    }
    this.refresh();
    // 后端启用时后台刷新地址/优惠券/菜单缓存，成功后重算结算（未启用时为无操作）
    addressService.refreshAddresses().then((ok) => {
      if (ok) this.refresh();
    });
    couponService.refreshCoupons().then((ok) => {
      if (ok) this.refresh();
    });
    menuService.refreshMenu().then((ok) => {
      if (ok) this.refresh();
    });
  },

  refresh() {
    const store = storeService.getCurrentStore();
    const deliveryType = storeService.getDeliveryType();
    const deliverySupported = deliveryType !== 'delivery' || !!store.supportsDelivery;

    // 结算商品：购物车中已勾选的条目
    const cart = cartService.loadCart();
    const checked = cart.filter((i) => i.checked !== false);
    const items = checked.map((it) => {
      const dish = menuService.getDish(it.dishId);
      const invalidText = cartService.itemInvalidText(it, dish);
      return {
        key: it.key,
        dishId: it.dishId,
        name: it.name,
        image: it.image,
        icon: it.icon || '🍣',
        specText: it.specText,
        qty: it.qty,
        unitPriceText: '¥' + formatMoney(it.unitPrice),
        subtotalText: '¥' + formatMoney(it.unitPrice * it.qty),
        invalid: !!invalidText,
        invalidText: invalidText
      };
    });
    const validChecked = checked.filter((it) => {
      const dish = menuService.getDish(it.dishId);
      return !cartService.itemInvalidText(it, dish);
    });
    const calcItems = validChecked.map((it) => ({ dishId: it.dishId, unitPrice: it.unitPrice, qty: it.qty }));

    let address = this.data.address;
    if (!address) address = addressService.getDefaultAddress();

    // 优惠券
    let couponId = storage.get(COUPON_KEY, '') || '';
    let coupon = null;
    let couponText = '选择优惠券';
    let couponHint = '暂无可用优惠券';
    if (couponId) {
      const c = couponService.getCoupon(couponId);
      const el = calcItems.length ? couponEligibility(c, calcItems) : { usable: false, reason: '请先选择商品' };
      if (c && el.usable) {
        coupon = c;
        couponText = c.title + '（' + c.scope + '）';
        couponHint = '已减 ¥' + formatMoney(c.amount);
      } else {
        couponId = '';
        storage.set(COUPON_KEY, '');
        couponHint = c ? c.title + ' 不可用：' + el.reason : '暂无可用优惠券';
      }
    }

    const amounts = calcOrderAmounts(calcItems, deliveryType, coupon);
    // 时段按当前时刻与营业时间动态生成（已过时段不展示）
    const nowTs = Date.now();
    const pickupSlots = genTimeSlots(store, 'pickup', nowTs);
    const deliverySlots = genTimeSlots(store, 'delivery', nowTs);
    const payChannelId = this.data.payChannelId || 'wechat';
    const ch = PAY_CHANNELS.find((c) => c.id === payChannelId) || PAY_CHANNELS[0];

    this.setData({
      pickupSlots: pickupSlots,
      deliverySlots: deliverySlots,
      pickupTime: pickupSlots.indexOf(this.data.pickupTime) >= 0 ? this.data.pickupTime : '',
      deliveryTime: deliverySlots.indexOf(this.data.deliveryTime) >= 0 ? this.data.deliveryTime : deliverySlots[0],
      deliveryType: deliveryType,
      store: store,
      deliverySupported: deliverySupported,
      address: address || null,
      items: items,
      itemsEmpty: items.length === 0,
      couponId: coupon ? coupon.id : '',
      couponText: couponText,
      couponHint: couponHint,
      goodsAmountText: formatMoney(amounts.goodsAmount),
      packingFeeText: formatMoney(amounts.packingFee),
      deliveryFeeText: deliveryType === 'delivery' ? '¥' + formatMoney(amounts.deliveryFee) : '免配送费',
      couponDiscountText: formatMoney(amounts.couponDiscount),
      totalText: formatMoney(amounts.totalAmount),
      totalFen: amounts.totalAmount,
      payChannels: decorateChannel(PAY_CHANNELS, ch.id),
      payChannelId: ch.id,
      payChannelName: ch.name
    });
    this._checked = checked;
    this._validChecked = validChecked;
    this._calcItems = calcItems;
    this._hasInvalid = items.some((it) => it.invalid);
    this._amounts = amounts;
    this._coupon = coupon;
  },

  // ---------- 取餐方式 / 门店 / 地址 / 时间 ----------
  onSwitchType(e) {
    const type = e.currentTarget.dataset.type;
    if (!type || type === this.data.deliveryType) return;
    const store = storeService.getCurrentStore();
    if (type === 'delivery' && !store.supportsDelivery) {
      ui.toast('当前门店不支持配送，请切换门店或选择到店自取');
      return;
    }
    storeService.setDeliveryType(type);
    this.refresh();
  },

  onChooseStore() {
    wx.navigateTo({ url: '/pages/stores/stores' });
  },

  onChooseAddress() {
    wx.navigateTo({
      url: '/pages/address/address?select=1',
      events: {
        // 地址页通过 EventChannel 回传选中地址；onShow 时统一消费并刷新
        selectAddress: (addr) => {
          const app = getApp();
          if (app && app.globalData) app.globalData.pendingAddress = addr;
        }
      }
    });
  },

  onContactInput(e) {
    const field = e.currentTarget.dataset.field;
    const contact = Object.assign({}, this.data.contact);
    contact[field] = e.detail.value;
    this.setData({ contact: contact });
  },

  onPickTime(e) {
    const { type, value } = e.currentTarget.dataset;
    if (type === 'pickup') this.setData({ pickupTime: value });
    else this.setData({ deliveryTime: value });
  },

  onRemarkInput(e) {
    const v = String(e.detail.value || '').slice(0, 100);
    this.setData({ remark: v, remarkCount: v.length });
  },

  // ---------- 优惠券 ----------
  async onOpenCoupon() {
    if (!this._calcItems || !this._calcItems.length) {
      ui.toast('没有可结算的商品');
      return;
    }
    await couponService.refreshCoupons();
    const options = couponService.listCouponOptions(this._calcItems, this.data.couponId);
    this.setData({ couponSheetVisible: true, couponOptions: options });
  },

  onCloseCoupon() {
    this.setData({ couponSheetVisible: false });
  },

  onSelectCoupon(e) {
    const id = e.currentTarget.dataset.id;
    const opt = this.data.couponOptions.find((c) => c.id === id);
    if (!opt) return;
    if (!opt.usable) {
      // 不满足使用门槛或不可用时不能选中，并说明原因
      ui.toast(opt.reason || '该优惠券不可用');
      return;
    }
    storage.set(COUPON_KEY, id);
    this.setData({ couponSheetVisible: false });
    this.refresh();
  },

  onNoCoupon() {
    storage.set(COUPON_KEY, '');
    this.setData({ couponSheetVisible: false });
    this.refresh();
  },

  // ---------- 支付方式 ----------
  onSelectChannel(e) {
    const id = e.currentTarget.dataset.id;
    const ch = PAY_CHANNELS.find((c) => c.id === id);
    if (!ch) return;
    this.setData({ payChannelId: ch.id, payChannelName: ch.name, payChannels: decorateChannel(PAY_CHANNELS, ch.id) });
  },

  onSimulateFailChange(e) {
    this.setData({ simulateFail: !!e.detail.value });
  },

  // ---------- 提交订单 ----------
  async onSubmit() {
    if (this.data.submitting) return;
    if (!this.guardLogin()) return;
    const d = this.data;
    // 营业时间校验：打烊门店不可下单
    if (d.store && !isOpenNow(d.store)) {
      ui.toast('门店已打烊（营业时间 ' + d.store.businessHours + '），请稍后再下单');
      return;
    }
    const calcItems = this._calcItems || [];
    if (this._hasInvalid) {
      const bad = (this.data.items || []).find((it) => it.invalid);
      ui.toast((bad && bad.invalidText ? bad.name + ' ' + bad.invalidText : '存在不可结算商品') + '，请返回购物车调整');
      return;
    }
    if (!calcItems.length) {
      ui.toast('没有可结算的商品，请先选择商品');
      return;
    }
    if (d.deliveryType === 'delivery') {
      if (!d.deliverySupported) {
        ui.toast('当前门店不支持配送，请切换门店或选择到店自取');
        return;
      }
      // 外卖订单必须选择有效收货地址
      if (!d.address) {
        ui.toast('请先选择收货地址');
        return;
      }
      try {
        addressService.normalizeAddress(d.address);
      } catch (err) {
        ui.toast((err && err.message) || '收货地址无效');
        return;
      }
    } else {
      // 自取订单必须选择取餐门店和取餐时间
      if (!d.store) {
        ui.toast('请选择取餐门店');
        return;
      }
      if (!d.pickupTime) {
        ui.toast('请选择取餐时间');
        return;
      }
      const phone = String(d.contact.phone || '').trim();
      if (phone && !PHONE_RE.test(phone)) {
        ui.toast('请填写正确的 11 位联系手机号');
        return;
      }
    }
    if (!d.payChannelId) {
      ui.toast('请选择支付方式');
      return;
    }

    // 提交前再校验一次商品可售与库存
    for (let i = 0; i < calcItems.length; i++) {
      const dish = menuService.getDish(calcItems[i].dishId);
      if (!dish || dish.onSale === false) {
        ui.toast('商品「' + calcItems[i].name + '」已下架，请返回购物车调整');
        return;
      }
      if (dish.soldOut) {
        ui.toast('商品「' + dish.name + '」已售罄，请返回购物车调整');
        return;
      }
      if (calcItems[i].qty > dish.stockRemaining) {
        ui.toast('「' + dish.name + '」库存不足，仅剩 ' + dish.stockRemaining + ' 份');
        return;
      }
    }

    let order;
    try {
      order = await orderService.submitOrder({
        cart: this._validChecked || this._checked,
        deliveryType: d.deliveryType,
        storeId: d.store.id,
        address: d.address,
        contact: d.contact,
        pickupTime: d.deliveryType === 'pickup' ? d.pickupTime : undefined,
        deliveryTime: d.deliveryType === 'delivery' ? d.deliveryTime : undefined,
        remark: d.remark,
        couponId: d.couponId || undefined
      });
    } catch (err) {
      ui.toast((err && err.message) || '提交失败，请重试');
      return;
    }

    // 下单成功：移除已结算商品、清空本次使用的优惠券选择
    const keys = (this._validChecked || this._checked).map((i) => i.key);
    cartService.removeItems(keys);
    storage.set(COUPON_KEY, '');

    // 进入支付：按钮显示加载状态，防止重复提交
    const orderNo = order.orderNo;
    this.setData({ submitting: true, submitText: '支付中…' });
    orderService
      .payOrder(orderNo, { channel: d.payChannelId, simulateFail: d.showSimulateFail ? d.simulateFail : false })
      .then(() => {
        this.setData({ submitting: false, submitText: '提交订单' });
        wx.redirectTo({ url: '/pages/pay-result/pay-result?orderNo=' + orderNo + '&status=success' });
      })
      .catch((err) => {
        this.setData({ submitting: false, submitText: '提交订单' });
        const msg = (err && err.message) || '支付失败，请重试';
        wx.redirectTo({
          url: '/pages/pay-result/pay-result?orderNo=' + orderNo + '&status=fail&msg=' + encodeURIComponent(msg)
        });
      });
  },

  onGoMenu() {
    wx.switchTab({ url: '/pages/menu/menu' });
  },

  noop() {}
});