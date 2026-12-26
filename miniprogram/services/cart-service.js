// 购物车持久化服务：页面只与本模块交互
const storage = require('./storage');
const cartUtil = require('../utils/cart');

const CART_KEY = 'shousi:cart:v1';

function loadCart() {
  const c = storage.get(CART_KEY, []);
  return Array.isArray(c) ? c : [];
}

function saveCart(cart) {
  storage.set(CART_KEY, cart);
  return cart;
}

function addToCart(dish, selections, qty) {
  const item = cartUtil.createCartItem(dish, selections, qty);
  const cart = cartUtil.addItem(loadCart(), item);
  return saveCart(cart);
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

function clearCart() {
  return saveCart([]);
}

module.exports = { loadCart, saveCart, addToCart, updateQty, setQty, removeItem, clearCart };