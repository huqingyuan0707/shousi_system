const menuService = require('../../services/menu-service');
const cartService = require('../../services/cart-service');
const storeService = require('../../services/store-service');
const userService = require('../../services/user-service');
const { calcOrderAmounts } = require('../../utils/pricing');
const { formatMoney } = require('../../utils/format');
const ui = require('../../utils/ui');
const { RULES } = require('../../config/rules');

function decorateDish(d) {
  return {
    id: d.id,
    categoryId: d.categoryId,
    name: d.name,
    image: d.image,
    icon: d.icon || '🍣',
    desc: d.desc,
    tags: (d.tags || []).slice(0, 2),
    sales: d.sales,
    rating: d.rating,
    priceText: '¥' + formatMoney(d.unitPriceDefault) + (d.hasExtraPrice ? ' 起' : ''),
    soldOut: d.soldOut,
    offSale: d.onSale === false,
    soldOutText: !d.onSale ? '已下架' : d.stockRemaining <= 0 ? '已售罄' : d.stockRemaining <= 5 ? '仅剩 ' + d.stockRemaining + ' 份' : '',
    unavailable: d.soldOut || d.onSale === false,
    needsSpec: d.needsSpecSelection
  };
}

Page({
  data: {
    loading: true,
    loadError: '',
    store: null,
    deliveryType: 'delivery',
    deliverySupported: true,
    notice: '',
    noticeError: false,
    categories: [],
    activeCategoryId: '',
    dishes: [],
    cartCount: 0,
    cartTotalText: '0.00',
    cartTip: '',
    canCheckout: false,
    loggedIn: true,
    animatingDishId: '',
    cartBump: false
  },

  onShow() {
    this.refreshAll();
    this.ensureDeliveryAddress();
    // 后端启用时后台刷新菜单缓存，成功后以服务端库存/收藏为准重渲染
    menuService.refreshMenu().then((ok) => {
      if (ok) this.refreshAll();
    });
  },

  refreshAll() {
    const first = !this._inited;
    if (first) this.setData({ loading: true, loadError: '' });
    try {
      const store = storeService.getCurrentStore();
      const deliveryType = storeService.getDeliveryType();
      const categories = menuService.getCategories();
      let active = this.data.activeCategoryId || (categories[0] && categories[0].id) || '';
      if (!categories.some((c) => c.id === active)) active = (categories[0] && categories[0].id) || '';
      const deliverySupported = deliveryType !== 'delivery' || !!store.supportsDelivery;
      let notice = '';
      let noticeError = false;
      if (deliveryType === 'pickup') {
        notice = '到店自取 · ' + store.fullName + ' · 营业 ' + store.businessHours;
      } else if (!deliverySupported) {
        notice = '当前门店不支持配送，请切换门店或选择到店自取';
        noticeError = true;
      } else {
        notice =
          '外卖配送 · 满 ' + RULES.minOrderAmount / 100 + ' 元起送 · 满 ' + RULES.freeDeliveryThreshold / 100 + ' 元免配送费';
      }
      const rawDishes = menuService.listByCategory(active).map(decorateDish);
      this._inited = true;
      this.setData(
        {
          loading: false,
          loadError: '',
          store: store,
          deliveryType: deliveryType,
          deliverySupported: deliverySupported,
          notice: notice,
          noticeError: noticeError,
          categories: categories,
          activeCategoryId: active,
          dishes: rawDishes,
          loggedIn: !!userService.getUser()
        },
        () => this.refreshCart()
      );
    } catch (err) {
      this.setData({ loading: false, loadError: (err && err.message) || '加载失败，请重试' });
    }
  },

  refreshCart() {
    cartService.persistInvalidUnchecked();
    const cart = cartService.loadCart();
    const settleCart = cartService.settleableItems(cart);
    const { deliveryType, store } = this.data;
    const amounts = calcOrderAmounts(settleCart, deliveryType);
    let tip = '';
    let canCheckout = amounts.canCheckout;
    if (amounts.count === 0) tip = '购物车是空的，快选几贯寿司吧';
    else if (deliveryType === 'delivery' && store && !store.supportsDelivery) {
      tip = '当前门店不支持配送';
      canCheckout = false;
    } else if (amounts.minOrderShortfall > 0) tip = '差 ¥' + formatMoney(amounts.minOrderShortfall) + ' 起送';
    else tip = deliveryType === 'delivery' ? (amounts.deliveryFee ? '另需配送费 ¥' + formatMoney(amounts.deliveryFee) : '已免配送费') : '到店自取免配送费';

    const qtyMap = {};
    cart.forEach((it) => {
      qtyMap[it.dishId] = (qtyMap[it.dishId] || 0) + it.qty;
    });
    const dishes = this.data.dishes.map((d) => Object.assign({}, d, { qtyInCart: qtyMap[d.id] || 0 }));

    this.setData({
      cartCount: amounts.count,
      cartTotalText: formatMoney(amounts.totalAmount),
      cartTip: tip,
      canCheckout: canCheckout,
      dishes: dishes
    });
  },

  onRetry() {
    this.refreshAll();
  },

  onSwitchStore() {
    wx.navigateTo({ url: '/pages/stores/stores' });
  },

  onSwitchType(e) {
    const type = e.currentTarget.dataset.type;
    if (!type || type === this.data.deliveryType) return;
    const store = storeService.getCurrentStore();
    if (type === 'delivery' && !store.supportsDelivery) {
      wx.showModal({
        title: '当前门店不支持配送',
        content: store.fullName + ' 仅支持到店自取，是否切换门店？',
        confirmText: '去切换',
        confirmColor: '#c93a2b',
        success: (res) => {
          if (res.confirm) wx.navigateTo({ url: '/pages/stores/stores' });
        }
      });
      return;
    }
    storeService.setDeliveryType(type);
    this.setData({ deliveryType: type }, () => {
      this.refreshAll();
      if (type === 'delivery') this.ensureDeliveryAddress();
    });
  },

  needsDeliveryAddress() {
    if (this.data.deliveryType !== 'delivery') return false;
    const store = this.data.store || storeService.getCurrentStore();
    if (!store || !store.supportsDelivery) return false;
    const addressService = require('../../services/address-service');
    return !addressService.listAddresses().length;
  },

  blockIfNeedAddress() {
    if (!this.needsDeliveryAddress()) return false;
    ui.toast('请先选择收货地址');
    wx.navigateTo({ url: '/pages/address/address?select=1&from=menu' });
    return true;
  },

  ensureDeliveryAddress() {
    const deliveryType = storeService.getDeliveryType();
    const store = storeService.getCurrentStore();
    if (deliveryType !== 'delivery' || !store.supportsDelivery) return;
    const addressService = require('../../services/address-service');
    const goSelect = () => {
      if (storeService.getDeliveryType() !== 'delivery') return;
      if (addressService.listAddresses().length) return;
      if (this._goingAddress) return;
      this._goingAddress = true;
      ui.toast('请先选择收货地址');
      wx.navigateTo({
        url: '/pages/address/address?select=1&from=menu',
        complete: () => {
          this._goingAddress = false;
        }
      });
    };
    addressService.refreshAddresses().then(goSelect).catch(goSelect);
  },

  onSearchTap() {
    if (this.blockIfNeedAddress()) return;
    wx.navigateTo({ url: '/pages/search/search' });
  },

  onLoginTap() {
    wx.navigateTo({ url: '/pages/login/login' });
  },

  onCategoryTap(e) {
    const id = e.currentTarget.dataset.id;
    if (!id || id === this.data.activeCategoryId) return;
    const dishes = menuService.listByCategory(id).map(decorateDish);
    this.setData({ activeCategoryId: id, dishes: dishes }, () => this.refreshCart());
  },

  onDishTap(e) {
    if (this.blockIfNeedAddress()) return;
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: '/pages/dish-detail/dish-detail?id=' + id });
  },

  onAdd(e) {
    if (this.blockIfNeedAddress()) return;
    const id = e.currentTarget.dataset.id;
    const dish = menuService.getDish(id);
    if (!dish) return;
    if (dish.onSale === false) {
      ui.toast('商品已下架');
      return;
    }
    if (dish.soldOut) {
      ui.toast('商品「' + dish.name + '」已售罄');
      return;
    }
    if (dish.needsSpecSelection) {
      // 存在多选规格：进入详情页选择规格后再加入购物车
      wx.navigateTo({ url: '/pages/dish-detail/dish-detail?id=' + id });
      return;
    }
    const inCart = cartService.countDish(id);
    if (inCart + 1 > dish.stockRemaining) {
      ui.toast('「' + dish.name + '」库存不足，仅剩 ' + dish.stockRemaining + ' 份');
      return;
    }
    try {
      cartService.addToCart(dish, [], 1);
    } catch (err) {
      ui.toast((err && err.message) || '加购失败');
      return;
    }
    this.playAddAnim(id);
    ui.toast('已加入购物车', 'success');
    this.refreshCart();
  },

  playAddAnim(id) {
    this.setData({ animatingDishId: id, cartBump: true });
    setTimeout(() => {
      this.setData({ animatingDishId: '', cartBump: false });
    }, 380);
  },

  onCartTap() {
    if (this.blockIfNeedAddress()) return;
    wx.navigateTo({ url: '/pages/cart/cart' });
  },

  onCheckoutTap() {
    if (this.blockIfNeedAddress()) return;
    if (this.data.cartCount === 0) {
      ui.toast('购物车为空，请先选择商品');
      return;
    }
    if (!this.data.canCheckout) {
      ui.toast(this.data.cartTip || '当前无法结算');
      return;
    }
    if (this.data.deliveryType === 'delivery') {
      const addressService = require('../../services/address-service');
      if (!addressService.listAddresses().length) {
        ui.toast('请先选择收货地址');
        wx.navigateTo({ url: '/pages/address/address?select=1&from=menu' });
        return;
      }
    }
    wx.navigateTo({ url: '/pages/checkout/checkout' });
  }
});