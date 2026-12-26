const { CATEGORIES, DISHES } = require('../../data/menu');
const { STORE, RULES } = require('../../config/rules');
const cartUtil = require('../../utils/cart');
const cartService = require('../../services/cart-service');
const pricing = require('../../utils/pricing');
const { formatMoney } = require('../../utils/format');

Page({
  data: {
    store: STORE,
    categories: CATEGORIES,
    activeCategoryId: CATEGORIES[0].id,
    dishes: [],
    cartCount: 0,
    cartTotalText: '0.00',
    minOrderText: formatMoney(RULES.minOrderAmount),
    freeDeliveryText: formatMoney(RULES.freeDeliveryThreshold),
    popupVisible: false,
    popupDish: null,
    popupGroups: [],
    popupQty: 1,
    popupPriceText: '0.00'
  },

  onLoad() {
    this.refresh();
  },

  onShow() {
    this.refresh();
  },

  refresh() {
    this.loadDishes();
    this.refreshCartBar();
  },

  loadDishes() {
    const active = this.data.activeCategoryId;
    const cart = cartService.loadCart();
    const dishes = DISHES.filter(function (d) {
      return d.categoryId === active;
    }).map(function (d) {
      return {
        id: d.id,
        name: d.name,
        desc: d.desc,
        icon: d.icon,
        priceText: formatMoney(pricing.calcUnitPrice(d, [])),
        hasExtra: pricing.hasExtraPrice(d),
        needSpec: pricing.needsSpecSelection(d),
        cartQty: cartUtil.countDish(cart, d.id)
      };
    });
    this.setData({ dishes: dishes });
  },

  refreshCartBar() {
    const cart = cartService.loadCart();
    const amounts = pricing.calcOrderAmounts(cart, 'delivery');
    this.setData({
      cartCount: amounts.count,
      cartTotalText: formatMoney(amounts.goodsAmount)
    });
  },

  onSelectCategory(e) {
    const id = e.currentTarget.dataset.id;
    if (!id || id === this.data.activeCategoryId) return;
    this.setData({ activeCategoryId: id }, () => this.loadDishes());
  },

  onTapDishAdd(e) {
    const id = e.currentTarget.dataset.id;
    const dish = DISHES.find(function (d) {
      return d.id === id;
    });
    if (!dish) return;
    if (pricing.needsSpecSelection(dish)) {
      this.openSpecPopup(dish);
      return;
    }
    cartService.addToCart(dish, [], 1);
    this.refresh();
    wx.showToast({ title: '已加入购物车', icon: 'none', duration: 800 });
  },

  openSpecPopup(dish) {
    const groups = (dish.specGroups || [])
      .filter(function (g) {
        return (g.options || []).length > 0;
      })
      .map(function (g) {
        return {
          id: g.id,
          name: g.name,
          options: g.options.map(function (o, idx) {
            return {
              id: o.id,
              name: o.name,
              priceDeltaText: o.priceDelta > 0 ? '+¥' + formatMoney(o.priceDelta) : '',
              selected: idx === 0
            };
          })
        };
      });
    this.setData(
      {
        popupVisible: true,
        popupDish: { id: dish.id, name: dish.name, desc: dish.desc, icon: dish.icon },
        popupGroups: groups,
        popupQty: 1
      },
      () => this.updatePopupPrice()
    );
  },

  collectPopupSelections() {
    const result = [];
    this.data.popupGroups.forEach(function (g) {
      const sel =
        g.options.find(function (o) {
          return o.selected;
        }) || g.options[0];
      if (sel) result.push({ groupId: g.id, optionId: sel.id });
    });
    return result;
  },

  updatePopupPrice() {
    if (!this.data.popupDish) return;
    const dish = DISHES.find((d) => d.id === this.data.popupDish.id);
    if (!dish) return;
    const unitPrice = pricing.calcUnitPrice(dish, this.collectPopupSelections());
    this.setData({ popupPriceText: formatMoney(unitPrice * this.data.popupQty) });
  },

  onSelectOption(e) {
    const groupId = e.currentTarget.dataset.groupId;
    const optionId = e.currentTarget.dataset.optionId;
    const groups = this.data.popupGroups.map(function (g) {
      if (g.id !== groupId) return g;
      return Object.assign({}, g, {
        options: g.options.map(function (o) {
          return Object.assign({}, o, { selected: o.id === optionId });
        })
      });
    });
    this.setData({ popupGroups: groups }, () => this.updatePopupPrice());
  },

  onPopupQty(e) {
    const delta = Number(e.currentTarget.dataset.delta);
    const qty = Math.max(1, Math.min(RULES.maxQtyPerItem, this.data.popupQty + delta));
    if (qty === this.data.popupQty) return;
    this.setData({ popupQty: qty }, () => this.updatePopupPrice());
  },

  closeSpecPopup() {
    this.setData({ popupVisible: false, popupDish: null, popupGroups: [], popupQty: 1 });
  },

  onConfirmSpec() {
    if (!this.data.popupDish) return;
    const dish = DISHES.find((d) => d.id === this.data.popupDish.id);
    if (!dish) return;
    try {
      cartService.addToCart(dish, this.collectPopupSelections(), this.data.popupQty);
    } catch (err) {
      wx.showToast({ title: (err && err.message) || '加入购物车失败', icon: 'none' });
      return;
    }
    this.closeSpecPopup();
    this.refresh();
    wx.showToast({ title: '已加入购物车', icon: 'none', duration: 800 });
  },

  onGoCart() {
    wx.switchTab({ url: '/pages/cart/cart' });
  },

  noop() {}
});