const cartService = require('../../services/cart-service');
const pricing = require('../../utils/pricing');
const { RULES } = require('../../config/rules');
const { formatMoney } = require('../../utils/format');

Page({
  data: {
    items: [],
    empty: true,
    summary: { count: 0, goodsText: '0.00', tip: '' }
  },

  onShow() {
    this.refresh();
  },

  refresh() {
    const cart = cartService.loadCart();
    const amounts = pricing.calcOrderAmounts(cart, 'delivery');
    const items = cart.map(function (it) {
      return Object.assign({}, it, {
        unitPriceText: formatMoney(it.unitPrice),
        subtotalText: formatMoney(it.unitPrice * it.qty)
      });
    });

    let tip;
    if (amounts.minOrderShortfall > 0) {
      tip = '外卖配送还差 ¥' + formatMoney(amounts.minOrderShortfall) + ' 起送，也可选择到店自提';
    } else if (amounts.goodsAmount >= RULES.freeDeliveryThreshold) {
      tip = '已满足满 ' + formatMoney(RULES.freeDeliveryThreshold) + ' 元免配送费';
    } else {
      tip =
        '满 ' +
        formatMoney(RULES.freeDeliveryThreshold) +
        ' 元免配送费（当前配送费 ¥' +
        formatMoney(RULES.deliveryFee) +
        '）';
    }

    this.setData({
      items: items,
      empty: cart.length === 0,
      summary: {
        count: amounts.count,
        goodsText: formatMoney(amounts.goodsAmount),
        tip: cart.length ? tip : ''
      }
    });
  },

  onDec(e) {
    const key = e.currentTarget.dataset.key;
    cartService.updateQty(key, -1);
    this.refresh();
  },

  onInc(e) {
    const key = e.currentTarget.dataset.key;
    const cart = cartService.loadCart();
    const item = cart.find(function (i) {
      return i.key === key;
    });
    if (!item) return;
    if (item.qty >= RULES.maxQtyPerItem) {
      wx.showToast({ title: '单品最多 ' + RULES.maxQtyPerItem + ' 份', icon: 'none' });
      return;
    }
    cartService.updateQty(key, 1);
    this.refresh();
  },

  onRemove(e) {
    const key = e.currentTarget.dataset.key;
    wx.showModal({
      title: '移除菜品',
      content: '确定从购物车移除该菜品吗？',
      success: (res) => {
        if (res.confirm) {
          cartService.removeItem(key);
          this.refresh();
        }
      }
    });
  },

  onClear() {
    if (!this.data.items.length) return;
    wx.showModal({
      title: '清空购物车',
      content: '确定清空全部已选菜品吗？',
      success: (res) => {
        if (res.confirm) {
          cartService.clearCart();
          this.refresh();
        }
      }
    });
  },

  onGoMenu() {
    wx.switchTab({ url: '/pages/menu/menu' });
  },

  onCheckout() {
    const cart = cartService.loadCart();
    if (!cart.length) {
      wx.showToast({ title: '请先选择菜品', icon: 'none' });
      return;
    }
    wx.navigateTo({ url: '/pages/checkout/checkout' });
  }
});