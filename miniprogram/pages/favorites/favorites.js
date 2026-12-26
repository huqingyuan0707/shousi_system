const menuService = require('../../services/menu-service');
const cartService = require('../../services/cart-service');
const { formatMoney } = require('../../utils/format');
const ui = require('../../utils/ui');

Page({
  data: {
    list: [],
    empty: true,
    animatingId: ''
  },

  onShow() {
    if (!ui.requireLogin('/pages/favorites/favorites')) return;
    this.refresh();
    menuService.refreshMenu().then((ok) => {
      if (ok) this.refresh();
    });
  },

  refresh() {
    const list = menuService.listFavoriteDishes().map((d) => ({
      id: d.id,
      name: d.name,
      image: d.image,
      icon: d.icon || '🍣',
      desc: d.desc,
      sales: d.sales,
      rating: d.rating,
      priceText: '¥' + formatMoney(d.unitPriceDefault) + (d.hasExtraPrice ? ' 起' : ''),
      soldOut: d.soldOut,
      offSale: d.onSale === false,
      unavailable: d.soldOut || d.onSale === false,
      unavailableText: d.onSale === false ? '已下架' : d.soldOut ? '已售罄' : '',
      needsSpec: d.needsSpecSelection,
      qtyInCart: cartService.countDish(d.id)
    }));
    this.setData({ list: list, empty: list.length === 0 });
  },

  onDishTap(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: '/pages/dish-detail/dish-detail?id=' + id });
  },

  // 取消收藏
  onToggleFav(e) {
    const id = e.currentTarget.dataset.id;
    menuService.removeFavorite(id);
    ui.toast('已取消收藏');
    this.refresh();
  },

  onAdd(e) {
    const storeService = require('../../services/store-service');
    if (storeService.getDeliveryType() === 'delivery') {
      const store = storeService.getCurrentStore();
      const addressService = require('../../services/address-service');
      if (store && store.supportsDelivery && !addressService.listAddresses().length) {
        ui.toast('请先选择收货地址');
        wx.navigateTo({ url: '/pages/address/address?select=1&from=menu' });
        return;
      }
    }
    const id = e.currentTarget.dataset.id;
    const dish = menuService.getDish(id);
    if (!dish) return;
    if (dish.onSale === false) {
      ui.toast('商品「' + dish.name + '」已下架');
      return;
    }
    if (dish.soldOut) {
      ui.toast('商品「' + dish.name + '」已售罄');
      return;
    }
    if (dish.needsSpecSelection) {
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
    this.refresh();
  },

  playAddAnim(id) {
    this.setData({ animatingId: id });
    setTimeout(() => {
      this.setData({ animatingId: '' });
    }, 380);
  },

  onGoMenu() {
    wx.switchTab({ url: '/pages/menu/menu' });
  }
});