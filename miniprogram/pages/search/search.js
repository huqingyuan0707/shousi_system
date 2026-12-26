const menuService = require('../../services/menu-service');
const cartService = require('../../services/cart-service');
const storage = require('../../services/storage');
const { formatMoney } = require('../../utils/format');
const ui = require('../../utils/ui');
const storeService = require('../../services/store-service');

function blockIfNeedAddress() {
  if (storeService.getDeliveryType() !== 'delivery') return false;
  const store = storeService.getCurrentStore();
  if (!store || !store.supportsDelivery) return false;
  const addressService = require('../../services/address-service');
  if (addressService.listAddresses().length) return false;
  ui.toast('请先选择收货地址');
  wx.navigateTo({ url: '/pages/address/address?select=1&from=menu' });
  return true;
}

const HISTORY_KEY = 'shousi:searchHistory:v1';
const HOT_KEYWORDS = ['三文鱼', '金枪鱼', '手卷', '刺身', '鳗鱼', '玉子烧', '甜虾', '抹茶'];

function decorateDish(d) {
  return {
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
    needsSpec: d.needsSpecSelection
  };
}

Page({
  data: {
    keyword: '',
    hotKeywords: HOT_KEYWORDS,
    history: [],
    results: [],
    searched: false,
    animatingId: ''
  },

  onLoad(options) {
    this.setData({ history: this.loadHistory() });
    const kw = options && options.keyword ? decodeURIComponent(options.keyword) : '';
    if (kw) {
      this.setData({ keyword: kw });
      this.doSearch(kw);
    }
    menuService.refreshMenu().then((ok) => {
      if (ok && this.data.keyword) this.doSearch(this.data.keyword);
    });
  },

  loadHistory() {
    const list = storage.get(HISTORY_KEY, []);
    return Array.isArray(list) ? list : [];
  },

  saveHistory(kw) {
    const word = String(kw || '').trim();
    if (!word) return;
    const next = [word].concat(this.loadHistory().filter((w) => w !== word)).slice(0, 8);
    storage.set(HISTORY_KEY, next);
    this.setData({ history: next });
  },

  onInput(e) {
    const kw = String(e.detail.value || '');
    this.setData({ keyword: kw });
    if (!kw.trim()) {
      this.setData({ results: [], searched: false });
      return;
    }
    this.doSearch(kw);
  },

  onSearchTap() {
    const kw = this.data.keyword.trim();
    if (!kw) {
      ui.toast('请输入要搜索的商品');
      return;
    }
    this.saveHistory(kw);
    this.doSearch(kw);
  },

  onKeywordTap(e) {
    const kw = e.currentTarget.dataset.kw;
    if (!kw) return;
    this.setData({ keyword: kw });
    this.saveHistory(kw);
    this.doSearch(kw);
  },

  onClearHistory() {
    storage.set(HISTORY_KEY, []);
    this.setData({ history: [] });
  },

  doSearch(kw) {
    const results = menuService.searchDishes(kw).map(decorateDish);
    this.setData({ results: results, searched: true });
  },

  onDishTap(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: '/pages/dish-detail/dish-detail?id=' + id });
  },

  onAddCart(e) {
    if (blockIfNeedAddress()) return;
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
      this.playAddAnim(id);
      ui.toast('已加入购物车', 'success');
    } catch (err) {
      ui.toast((err && err.message) || '加购失败');
    }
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
