const cartService = require('../../services/cart-service');
const addressService = require('../../services/address-service');
const orderService = require('../../services/order-service');
const pricing = require('../../utils/pricing');
const { RULES, STORE } = require('../../config/rules');
const { formatMoney } = require('../../utils/format');

Page({
  data: {
    store: STORE,
    deliveryType: 'delivery',
    minOrderText: formatMoney(RULES.minOrderAmount),
    items: [],
    address: null,
    remark: '',
    tip: '',
    submitting: false,
    amounts: {
      count: 0,
      goodsText: '0.00',
      packingText: '0.00',
      deliveryFeeText: '¥0.00',
      totalText: '0.00',
      canCheckout: false
    }
  },

  onLoad(options) {
    if (options && options.deliveryType === 'pickup') {
      this.setData({ deliveryType: 'pickup' });
    }
  },

  onShow() {
    this.refresh();
  },

  refresh() {
    const cart = cartService.loadCart();
    if (!cart.length) {
      wx.showToast({ title: '购物车为空，请先选择菜品', icon: 'none' });
      setTimeout(() => {
        wx.navigateBack();
      }, 600);
      return;
    }
    // 已选地址被删除或首次进入时，回退到默认地址
    let address = this.data.address;
    if (!address || !address.id || !addressService.getAddress(address.id)) {
      address = addressService.getDefaultAddress();
    }
    this.setData({ address: address });
    this.recalc(cart);
  },

  recalc(cart) {
    const list = cart || cartService.loadCart();
    const deliveryType = this.data.deliveryType;
    const amounts = pricing.calcOrderAmounts(list, deliveryType);
    const items = list.map(function (it) {
      return Object.assign({}, it, {
        unitPriceText: formatMoney(it.unitPrice),
        subtotalText: formatMoney(it.unitPrice * it.qty)
      });
    });

    const isDelivery = deliveryType !== 'pickup';
    let deliveryFeeText = '¥0.00';
    if (isDelivery) {
      deliveryFeeText = amounts.deliveryFee === 0 ? '免配送费' : '¥' + formatMoney(amounts.deliveryFee);
    }

    let tip = '';
    if (isDelivery && amounts.minOrderShortfall > 0) {
      tip =
        '外卖配送满 ' +
        formatMoney(RULES.minOrderAmount) +
        ' 元起送，还差 ' +
        formatMoney(amounts.minOrderShortfall) +
        ' 元，也可改为到店自取';
    } else if (isDelivery && amounts.freeDelivery) {
      tip = '已满足满 ' + formatMoney(RULES.freeDeliveryThreshold) + ' 元免配送费';
    }

    this.setData({
      items: items,
      tip: tip,
      amounts: {
        count: amounts.count,
        goodsText: formatMoney(amounts.goodsAmount),
        packingText: formatMoney(amounts.packingFee),
        deliveryFeeText: deliveryFeeText,
        totalText: formatMoney(amounts.totalAmount),
        canCheckout: amounts.canCheckout
      }
    });
  },

  onSwitchDeliveryType(e) {
    const type = e.currentTarget.dataset.type;
    if (!type || type === this.data.deliveryType) return;
    this.setData({ deliveryType: type }, () => this.recalc());
  },

  onChooseAddress() {
    wx.navigateTo({
      url: '/pages/address/address?select=1',
      events: {
        selectAddress: (addr) => {
          if (addr) this.setData({ address: addr });
        }
      }
    });
  },

  onRemarkInput(e) {
    this.setData({ remark: e.detail.value });
  },

  onSubmit() {
    if (this.data.submitting) return;
    const deliveryType = this.data.deliveryType;

    if (deliveryType !== 'pickup') {
      if (!this.data.address) {
        wx.showToast({ title: '请先添加并选择收货地址', icon: 'none' });
        return;
      }
    }

    let order;
    try {
      // 金额由 orderService.createOrder 按购物车重新计算，不信任页面传入金额
      order = orderService.createOrder({
        cart: cartService.loadCart(),
        deliveryType: deliveryType,
        address: deliveryType === 'pickup' ? null : this.data.address,
        remark: this.data.remark
      });
    } catch (err) {
      wx.showToast({ title: (err && err.message) || '下单失败', icon: 'none', duration: 2000 });
      return;
    }

    // 下单成功后清空购物车，避免重复下单；支付失败可在订单详情继续支付
    cartService.clearCart();
    this.setData({ submitting: true });

    wx.showModal({
      title: '模拟支付',
      content: '订单金额 ¥' + formatMoney(order.totalAmount) + '，当前为演示支付（不会真实扣款），是否立即支付？',
      confirmText: '立即支付',
      cancelText: '稍后支付',
      success: (res) => {
        if (!res.confirm) {
          wx.redirectTo({ url: '/pages/order-detail/order-detail?orderNo=' + order.orderNo });
          return;
        }
        orderService
          .payOrder(order.orderNo)
          .then(() => {
            wx.showToast({ title: '支付成功', icon: 'success' });
            wx.redirectTo({ url: '/pages/order-detail/order-detail?orderNo=' + order.orderNo });
          })
          .catch((err) => {
            wx.showToast({ title: (err && err.message) || '支付失败，可在订单详情重试', icon: 'none', duration: 2000 });
            wx.redirectTo({ url: '/pages/order-detail/order-detail?orderNo=' + order.orderNo });
          });
      }
    });
  }
});