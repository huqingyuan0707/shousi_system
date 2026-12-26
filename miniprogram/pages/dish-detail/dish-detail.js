const menuService = require('../../services/menu-service');
const cartService = require('../../services/cart-service');
const { calcUnitPrice, defaultOptionId } = require('../../utils/pricing');
const { formatMoney } = require('../../utils/format');
const ui = require('../../utils/ui');
const { RULES } = require('../../config/rules');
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

// 备注类规格组：默认选中默认选项，不要求用户必须操作
function isRemarkGroup(group) {
  return group.id === 'note' || group.name === '备注';
}

Page({
  data: {
    loading: true,
    loadError: '',
    dishId: '',
    dish: null,
    groups: [],
    specComplete: false,
    priceText: '',
    maxQty: 1,
    qty: 1,
    cartCount: 0,
    justAdded: false,
    unavailableText: ''
  },

  onLoad(options) {
    this.setData({ dishId: (options && options.id) || '' });
  },

  onShow() {
    this.loadDish();
    menuService.refreshMenu().then((ok) => {
      if (ok) this.loadDish();
    });
  },

  onShareAppMessage() {
    const d = this.data.dish;
    return {
      title: d ? d.name + ' · 鮨 · 松本' : '鮨 · 松本 寿司点单',
      path: '/pages/dish-detail/dish-detail?id=' + this.data.dishId
    };
  },

  loadDish() {
    this.setData({ loading: true, loadError: '' });
    try {
      const dish = menuService.getDish(this.data.dishId);
      if (!dish) throw new Error('商品不存在或已下架');
      this._dish = dish;
      // 首次进入：必选规格（多选项且非备注组）不预选，单一选项与备注组使用默认选项
      if (!this._selections) {
        const sel = {};
        (dish.specGroups || []).forEach((g) => {
          const opts = g.options || [];
          if (!opts.length) return;
          if (opts.length === 1 || isRemarkGroup(g) || g.required === false) {
            sel[g.id] = defaultOptionId(g);
          }
        });
        this._selections = sel;
      }
      this.applyDish(dish);
      this.setData({ loading: false });
    } catch (err) {
      this.setData({ loading: false, loadError: (err && err.message) || '加载失败，请重试' });
    }
  },

  applyDish(dish) {
    const sel = this._selections || {};
    const groups = (dish.specGroups || []).map((g) => {
      const required = (g.options || []).length > 1 && !isRemarkGroup(g) && g.required !== false;
      return {
        id: g.id,
        name: g.name,
        required: required,
        options: (g.options || []).map((o) => ({
          id: o.id,
          name: o.name,
          priceText: o.priceDelta > 0 ? '+¥' + formatMoney(o.priceDelta) : '',
          selected: sel[g.id] === o.id
        }))
      };
    });
    const requiredGroups = groups.filter((g) => g.required);
    const specComplete = requiredGroups.every((g) => !!sel[g.id]);
    const selectionsArr = Object.keys(sel).map((gid) => {
      const grp = (dish.specGroups || []).find((x) => x.id === gid);
      const opt = grp ? (grp.options || []).find((o) => o.id === sel[gid]) : null;
      return { groupId: gid, groupName: grp ? grp.name : gid, optionId: sel[gid], optionName: opt ? opt.name : '' };
    });
    let priceText = '¥' + formatMoney(dish.price) + ' 起';
    if (specComplete) priceText = '¥' + formatMoney(calcUnitPrice(dish, selectionsArr));

    const remaining = Math.max(0, dish.stockRemaining - cartService.countDish(dish.id));
    let maxQty = Math.max(1, Math.min(RULES.maxQtyPerItem, remaining || 0));
    if (remaining <= 0) maxQty = 1;
    let qty = Math.min(this.data.qty, maxQty);
    if (qty < 1) qty = 1;

    let unavailableText = '';
    if (dish.onSale === false) unavailableText = '商品已下架';
    else if (dish.soldOut || dish.stockRemaining <= 0) unavailableText = '已售罄';
    else if (remaining <= 0) unavailableText = '已售罄';

    this.setData({
      dish: dish,
      groups: groups,
      specComplete: specComplete,
      priceText: priceText,
      maxQty: maxQty,
      qty: qty,
      cartCount: require('../../utils/cart').countQty(cartService.loadCart()),
      unavailableText: unavailableText
    });
  },

  buildSelections() {
    const dish = this._dish;
    const sel = this._selections || {};
    const result = [];
    (dish.specGroups || []).forEach((g) => {
      if (!sel[g.id]) return;
      const opt = (g.options || []).find((o) => o.id === sel[g.id]);
      if (opt) result.push({ groupId: g.id, optionId: opt.id, groupName: g.name, optionName: opt.name });
    });
    return result;
  },

  onOptionTap(e) {
    const { group, option } = e.currentTarget.dataset;
    const grp = (this._dish.specGroups || []).find((g) => g.id === group);
    const opt = grp ? (grp.options || []).find((o) => o.id === option) : null;
    if (!opt) return;
    this._selections = Object.assign({}, this._selections, { [group]: option });
    this.applyDish(this._dish);
  },

  onQtyChange(e) {
    const delta = Number(e.currentTarget.dataset.delta) || 0;
    const next = this.data.qty + delta;
    if (next < 1) return;
    if (next > this.data.maxQty) {
      const dish = this._dish;
      ui.toast('库存不足，最多还可加 ' + Math.max(0, Math.min(RULES.maxQtyPerItem, dish.stockRemaining - cartService.countDish(dish.id))) + ' 份');
      return;
    }
    this.setData({ qty: next });
  },

  onToggleFavorite() {
    const dish = this._dish;
    if (!dish) return;
    if (dish.favorite) {
      menuService.removeFavorite(dish.id);
      ui.toast('已取消收藏');
    } else {
      menuService.addFavorite(dish.id);
      ui.toast('已收藏', 'success');
    }
    this.loadDish();
  },

  // 加购前统一校验：上下架/售罄/必选规格/库存
  validateBeforeAdd() {
    const dish = this._dish;
    if (!dish) return null;
    if (dish.onSale === false) {
      ui.toast('商品「' + dish.name + '」已下架');
      return null;
    }
    if (dish.soldOut || dish.stockRemaining <= 0) {
      ui.toast('商品「' + dish.name + '」已售罄');
      return null;
    }
    if (!this.data.specComplete) {
      const missing = this.data.groups.find((g) => g.required);
      // 必选规格未选择时，不能加入购物车或立即下单
      ui.toast('请选择' + (missing ? missing.name : '规格'));
      return null;
    }
    const inCart = cartService.countDish(dish.id);
    if (inCart + this.data.qty > dish.stockRemaining) {
      ui.toast('「' + dish.name + '」库存不足，仅剩 ' + dish.stockRemaining + ' 份');
      return null;
    }
    return { dish: dish, selections: this.buildSelections(), qty: this.data.qty };
  },

  onAddCart() {
    if (blockIfNeedAddress()) return;
    const payload = this.validateBeforeAdd();
    if (!payload) return;
    try {
      cartService.addToCart(payload.dish, payload.selections, payload.qty);
    } catch (err) {
      ui.toast((err && err.message) || '加购失败');
      return;
    }
    this.playAddAnim();
    ui.toast('已加入购物车', 'success');
    this.loadDish();
  },

  playAddAnim() {
    this.setData({ justAdded: true });
    setTimeout(() => {
      this.setData({ justAdded: false });
    }, 380);
  },

  onBuyNow() {
    if (blockIfNeedAddress()) return;
    const payload = this.validateBeforeAdd();
    if (!payload) return;
    try {
      const cart = cartService.addToCart(payload.dish, payload.selections, payload.qty);
      const { buildKey, normalizeSelections } = require('../../utils/cart');
      const key = buildKey(payload.dish.id, normalizeSelections(payload.dish, payload.selections));
      cartService.toggleChecked(key, true);
      void cart;
    } catch (err) {
      ui.toast((err && err.message) || '加购失败');
      return;
    }
    wx.navigateTo({ url: '/pages/checkout/checkout' });
  },

  onCartTap() {
    wx.navigateTo({ url: '/pages/cart/cart' });
  },

  onRetry() {
    this.loadDish();
  }
});