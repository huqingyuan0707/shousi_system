const cartService = require('../../services/cart-service');
const menuService = require('../../services/menu-service');
const couponService = require('../../services/coupon-service');
const storeService = require('../../services/store-service');
const storage = require('../../services/storage');
const cartUtil = require('../../utils/cart');
const { calcOrderAmounts, couponEligibility, calcCouponApplicableAmount } = require('../../utils/pricing');
const { formatMoney } = require('../../utils/format');
const ui = require('../../utils/ui');
const { RULES } = require('../../config/rules');

const COUPON_KEY = 'shousi:cartCoupon:v1';

Page({
  data: {
    items: [],
    validCount: 0,
    allChecked: false,
    manageMode: false,
    selectedQty: 0,
    deliveryType: 'delivery',
    deliverySupported: true,
    goodsAmountText: '0.00',
    packingFeeText: '0.00',
    deliveryFeeText: '0.00',
    deliveryFeeLabel: '配送费',
    couponDiscountText: '0.00',
    totalText: '0.00',
    couponId: '',
    couponText: '选择优惠券',
    couponHint: '',
    fullReduceText: '',
    canCheckout: false,
    checkoutTip: '',
    couponSheetVisible: false,
    couponOptions: []
  },

  onShow() {
    this.refresh();
  },

  refresh() {
    const cart = cartService.loadCart();
    const store = storeService.getCurrentStore();
    const deliveryType = storeService.getDeliveryType();
    const deliverySupported = deliveryType !== 'delivery' || !!store.supportsDelivery;

    const items = cart.map((it) => {
      const dish = menuService.getDish(it.dishId);
      let invalidText = '';
      if (!dish) invalidText = '商品已下架';
      else if (dish.onSale === false) invalidText = '商品已下架';
      else if (dish.stockRemaining <= 0) invalidText = '商品已售罄';
      else if (it.qty > dish.stockRemaining) invalidText = '库存不足，仅剩 ' + dish.stockRemaining + ' 份';
      const invalid = !!invalidText;
      const checked = it.checked !== false;
      return {
        key: it.key,
        dishId: it.dishId,
        name: it.name,
        image: it.image,
        icon: it.icon || '🍣',
        specText: it.specText,
        qty: it.qty,
        qtyText: '¥' + formatMoney(it.unitPrice) + ' × ' + it.qty,
        checked: checked,
        invalid: invalid,
        invalidText: invalidText,
        plusDisabled: !!invalid || it.qty >= RULES.maxQtyPerItem
      };
    });

    // 失效（下架/售罄/库存不足）的商品不参与结算，也不计入勾选
    const validMap = {};
    const validList = [];
    items.forEach((i) => {
      if (!i.invalid) {
        validMap[i.key] = true;
        validList.push(i);
      }
    });
    let effectiveChecked = [];
    validList.forEach((i) => {
      if (i.checked) effectiveChecked.push(i);
    });
    // 若勾选项全部失效，回退为全部有效项选中
    if (effectiveChecked.length === 0 && validList.length > 0 && items.every((i) => i.invalid || i.checked)) {
      effectiveChecked = validList;
    }
    // 重算展示勾选态（无效商品不显示勾选）
    const effMap = {};
    effectiveChecked.forEach((i) => {
      effMap[i.key] = true;
    });
    // 若用户取消勾选了全部有效项，则保持全部未选：仅当原始勾选数与有效数一致时才兜底
    const rawCheckedCount = items.filter((i) => i.checked).length;
    if (rawCheckedCount === 0) {
      effectiveChecked = [];
      Object.keys(effMap).forEach((k) => delete effMap[k]);
    }
    items.forEach((i) => {
      if (i.invalid) i.checked = false;
    });

    // 仅按「有效且勾选」的商品参与金额计算（数量取勾选态）
    const checkedItems = items
      .filter((i) => !i.invalid && i.checked)
      .map((i) => ({ dishId: i.dishId, unitPrice: cart.find((c) => c.key === i.key).unitPrice, qty: i.qty }));

    // 优惠券校验
    let couponId = storage.get(COUPON_KEY, '') || '';
    let coupon = null;
    let couponText = '选择优惠券';
    let couponHint = '';
    if (couponId) {
      const c = couponService.getCoupon(couponId);
      const el = checkedItems.length ? couponEligibility(c, checkedItems) : { usable: false, reason: '请先选择商品' };
      if (c && el.usable) {
        coupon = c;
        couponText = c.title + '（' + c.scope + '）';
        couponHint = '已减 ¥' + formatMoney(c.amount);
      } else {
        couponHint = (c ? c.title + ' 不可用：' + el.reason : '优惠券不可用');
        couponId = '';
        storage.set(COUPON_KEY, '');
      }
    } else {
      // 提示可用券数量
      const usableCount = couponService.listCoupons('available').filter((c) => checkedItems.length && couponEligibility(c, checkedItems).usable).length;
      couponHint = usableCount > 0 ? usableCount + ' 张可用' : '暂无可用优惠券';
    }

    const amounts = calcOrderAmounts(checkedItems, deliveryType, coupon);
    let canCheckout = amounts.canCheckout && deliverySupported;
    let checkoutTip = '';
    if (amounts.count === 0) checkoutTip = '请选择要结算的商品';
    else if (!deliverySupported) checkoutTip = '当前门店不支持配送，请切换门店或选择到店自取';
    else if (amounts.minOrderShortfall > 0) checkoutTip = '差 ¥' + formatMoney(amounts.minOrderShortfall) + ' 起送';
    else checkoutTip = '';

    const fullReduceText = amounts.count
      ? amounts.freeDelivery
        ? '已满足满 ' + RULES.freeDeliveryThreshold / 100 + ' 元免配送费'
        : deliveryType === 'delivery'
        ? '满 ' + RULES.freeDeliveryThreshold / 100 + ' 元免配送费，还差 ¥' + formatMoney(Math.max(0, RULES.freeDeliveryThreshold - amounts.goodsAmount))
        : '到店自取免配送费'
      : '';

    const valid = validList.length;
    const checkedValid = items.filter((i) => !i.invalid && i.checked).length;

    this.setData({
      items: items,
      validCount: valid,
      allChecked: valid > 0 && checkedValid === valid,
      selectedQty: amounts.count,
      deliveryType: deliveryType,
      deliverySupported: deliverySupported,
      goodsAmountText: formatMoney(amounts.goodsAmount),
      packingFeeText: formatMoney(amounts.packingFee),
      deliveryFeeText: deliveryType === 'delivery' ? formatMoney(amounts.deliveryFee) : '免配送费',
      deliveryFeeLabel: '配送费',
      couponDiscountText: formatMoney(amounts.couponDiscount),
      totalText: formatMoney(amounts.totalAmount),
      couponId: coupon ? coupon.id : '',
      couponText: couponText,
      couponHint: couponHint,
      fullReduceText: fullReduceText,
      canCheckout: canCheckout,
      checkoutTip: checkoutTip
    });
    this._checkedItems = checkedItems;
    this._amounts = amounts;
    this._coupon = coupon;
    this._checkedKeyMap = {};
    items.forEach((i) => {
      if (!i.invalid && i.checked) this._checkedKeyMap[i.key] = true;
    });
  },

  onToggleItem(e) {
    const key = e.currentTarget.dataset.key;
    const item = this.data.items.find((i) => i.key === key);
    if (!item) return;
    if (item.invalid) {
      ui.toast(item.invalidText + '，不能参与结算');
      return;
    }
    cartService.toggleChecked(key, !item.checked);
    this.refresh();
  },

  onToggleAll() {
    const keys = {};
    this.data.items.forEach((i) => {
      if (!i.invalid) keys[i.key] = true;
    });
    if (!Object.keys(keys).length) {
      ui.toast('没有可结算的商品');
      return;
    }
    cartService.toggleAllChecked(!this.data.allChecked, keys);
    this.refresh();
  },

  onPlus(e) {
    const key = e.currentTarget.dataset.key;
    const it = this.data.items.find((i) => i.key === key);
    if (!it) return;
    if (it.invalid) {
      ui.toast(it.invalidText);
      return;
    }
    const dish = menuService.getDish(it.dishId);
    if (it.qty + 1 > dish.stockRemaining) {
      ui.toast('「' + dish.name + '」库存不足，仅剩 ' + dish.stockRemaining + ' 份');
      return;
    }
    if (it.qty + 1 > RULES.maxQtyPerItem) {
      ui.toast('单个商品最多购买 ' + RULES.maxQtyPerItem + ' 份');
      return;
    }
    cartService.updateQty(key, 1);
    this.refresh();
  },

  onMinus(e) {
    const key = e.currentTarget.dataset.key;
    const it = this.data.items.find((i) => i.key === key);
    if (!it) return;
    if (it.qty <= 1) {
      // 数量减少到 0 时提示是否删除商品
      ui.confirm('删除商品', '将「' + it.name + '」移出购物车？', '删除').then((ok) => {
        if (!ok) return;
        cartService.removeItem(key);
        this.refresh();
      });
      return;
    }
    cartService.updateQty(key, -1);
    this.refresh();
  },

  onDelete(e) {
    const key = e.currentTarget.dataset.key;
    ui.confirm('删除商品', '确定将该商品移出购物车吗？', '删除').then((ok) => {
      if (!ok) return;
      cartService.removeItem(key);
      this.refresh();
    });
  },

  onToggleManage() {
    this.setData({ manageMode: !this.data.manageMode });
  },

  onDeleteChecked() {
    const keys = this.data.items.filter((i) => !i.invalid && i.checked).map((i) => i.key);
    if (!keys.length) {
      ui.toast('请先勾选要删除的商品');
      return;
    }
    ui.confirm('删除商品', '确定删除选中的 ' + keys.length + ' 项商品吗？', '删除').then((ok) => {
      if (!ok) return;
      cartService.removeItems(keys);
      this.refresh();
    });
  },

  onClearCart() {
    if (!this.data.items.length) return;
    ui.confirm('清空购物车', '确定清空购物车中的全部商品吗？', '清空').then((ok) => {
      if (!ok) return;
      cartService.clearCart();
      storage.set(COUPON_KEY, '');
      this.refresh();
    });
  },

  // ---------- 优惠券选择 ----------
  onOpenCoupon() {
    const checked = this._checkedItems || [];
    if (!checked.length) {
      ui.toast('请先勾选要结算的商品');
      return;
    }
    const options = couponService.listCoupons().map((c) => {
      const el = couponEligibility(c, checked);
      let reason = el.reason;
      if (c.state === 'used') reason = '已使用';
      if (c.state === 'expired') reason = '已过期';
      return {
        id: c.id,
        title: c.title,
        scope: c.scope,
        thresholdText: c.thresholdText,
        validUntil: c.validUntil,
        amountText: '¥' + formatMoney(c.amount),
        usable: el.usable,
        reason: reason,
        selected: this.data.couponId === c.id
      };
    });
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
      // 不可用需说明原因，且不允许选中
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

  onCheckout() {
    if (!this.data.canCheckout) {
      ui.toast(this.data.checkoutTip || '当前无法结算');
      return;
    }
    wx.navigateTo({ url: '/pages/checkout/checkout' });
  },

  onGoMenu() {
    wx.switchTab({ url: '/pages/menu/menu' });
  },

  onDishTap(e) {
    const id = e.currentTarget.dataset.id;
    if (id) wx.navigateTo({ url: '/pages/dish-detail/dish-detail?id=' + id });
  },

  noop() {}
});