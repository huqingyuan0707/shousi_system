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

module.exports = {
  loadCart,
  saveCart,
  addToCart,
  updateQty,
  setQty,
  removeItem,
  removeItems,
  toggleChecked,
  toggleAllChecked,
  removeCheckedItems,
  clearCart,
  countDish
};