// 购物车持久化服务：勾选、增删改、失效清理
const storage = require('./storage');
const cartUtil = require('../utils/cart');

const CART_KEY = 'shousi:cart:v2';

function loadCart() {
  const c = storage.get(CART_KEY, []);
  if (!Array.isArray(c)) return [];
  return c.map(function (i) {
    return Object.assign({}, i, { checked: i.checked !== false });
  });
}

function itemInvalidText(item, dish) {
  if (!dish || dish.onSale === false) return '商品已下架';
  if (dish.stockRemaining <= 0) return '商品已售罄';
  if (item.qty > dish.stockRemaining) return '库存不足，仅剩 ' + dish.stockRemaining + ' 份';
  return '';
}

// 失效商品取消勾选并写回；返回最新购物车
function persistInvalidUnchecked() {
  const menuService = require('./menu-service');
  const cart = loadCart();
  let changed = false;
  const next = cart.map(function (it) {
    const dish = menuService.getDish(it.dishId);
    if (itemInvalidText(it, dish) && it.checked !== false) {
      changed = true;
      return Object.assign({}, it, { checked: false });
    }
    return it;
  });
  if (changed) saveCart(next);
  return next;
}

// 结算集合：有效且已勾选
function settleableItems(cart) {
  const menuService = require('./menu-service');
  return (cart || loadCart()).filter(function (it) {
    if (it.checked === false) return false;
    const dish = menuService.getDish(it.dishId);
    return !itemInvalidText(it, dish);
  });
}

function saveCart(cart) {
  storage.set(CART_KEY, cart);
  return cart;
}

function addToCart(dish, selections, qty) {
  const item = cartUtil.createCartItem(dish, selections, qty);
  return saveCart(cartUtil.addItem(loadCart(), item));
}

function updateQty(key, delta) {
  return saveCart(cartUtil.updateQty(loadCart(), key, delta));
}

function setQty(key, qty) {
  return saveCart(cartUtil.setQty(loadCart(), key, qty));
}

function removeItem(key) {
  return saveCart(cartUtil.removeItem(loadCart(), key));
}

function removeItems(keys) {
  return saveCart(cartUtil.removeItems(loadCart(), keys));
}

function toggleChecked(key, checked) {
  return saveCart(cartUtil.setChecked(loadCart(), key, checked));
}

function toggleAllChecked(checked, validKeys) {
  return saveCart(cartUtil.setAllChecked(loadCart(), checked, validKeys));
}

// 下单成功后移除已勾选（已结算）的商品
function removeCheckedItems() {
  const cart = loadCart();
  return saveCart(
    cart.filter(function (i) {
      return i.checked === false;
    })
  );
}

function clearCart() {
  return saveCart([]);
}

function countDish(dishId) {
  return cartUtil.countDish(loadCart(), dishId);
}

// 再次下单：把订单中仍可售的商品重新加入购物车；下架/售罄/库存不足的条目跳过
// 返回 { added, skipped }，提示文案由页面层处理
function reorderFromOrder(order) {
  const menuService = require('./menu-service');
  let added = 0;
  let skipped = 0;
  ((order && order.items) || []).forEach(function (it) {
    const dish = menuService.getDish(it.dishId);
    if (!dish || dish.onSale === false || dish.soldOut) {
      skipped++;
      return;
    }
    const inCart = countDish(dish.id);
    const available = Math.min(it.qty || 0, dish.stockRemaining - inCart);
    if (available <= 0) {
      skipped++;
      return;
    }
    try {
      addToCart(dish, it.selections || [], available);
      added++;
    } catch (err) {
      skipped++;
    }
  });
  return { added: added, skipped: skipped };
}

module.exports = {
  loadCart,
  saveCart,
  itemInvalidText,
  persistInvalidUnchecked,
  settleableItems,
  addToCart,
  updateQty,
  setQty,
  removeItem,
  removeItems,
  toggleChecked,
  toggleAllChecked,
  removeCheckedItems,
  clearCart,
  countDish,
  reorderFromOrder
};