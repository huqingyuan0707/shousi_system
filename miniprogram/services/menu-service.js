// 菜单与库存服务：在静态菜单基础上，结合本地订单计算剩余库存、上下架、收藏状态
const storage = require('./storage');
const { CATEGORIES, DISHES } = require('../data/menu');
const { ORDER_STATUS } = require('../config/rules');
const { calcUnitPrice, hasExtraPrice, needsSpecSelection, getDishById } = require('../utils/pricing');

const ORDERS_KEY = 'shousi:orders:v1';
const FAVORITES_KEY = 'shousi:favorites:v1';

// 已占用库存：未取消 / 未关闭 / 未完成？已完成同样占用（已售出）；取消与超时关闭才回补
function orderedQtyMap() {
  const orders = storage.get(ORDERS_KEY, []);
  const map = {};
  (Array.isArray(orders) ? orders : []).forEach(function (o) {
    if (o.status === ORDER_STATUS.CANCELLED || o.status === ORDER_STATUS.CLOSED) return;
    (o.items || []).forEach(function (it) {
      map[it.dishId] = (map[it.dishId] || 0) + (it.qty || 0);
    });
  });
  return map;
}

function stockRemaining(dishId) {
  const dish = getDishById(dishId);
  if (!dish) return 0;
  const ordered = orderedQtyMap()[dishId] || 0;
  return Math.max(0, (dish.stock || 0) - ordered);
}

function getDish(dishId) {
  const dish = getDishById(dishId);
  if (!dish) return null;
  const remain = stockRemaining(dishId);
  return Object.assign({}, dish, {
    stockRemaining: remain,
    soldOut: remain <= 0,
    onSale: dish.onSale !== false,
    favorite: isFavorite(dish.id),
    unitPriceDefault: calcUnitPrice(dish, []),
    hasExtraPrice: hasExtraPrice(dish),
    needsSpecSelection: needsSpecSelection(dish)
  });
}

function listDishes() {
  return DISHES.map(function (d) {
    return getDish(d.id);
  });
}

function getCategories() {
  return CATEGORIES;
}

function listByCategory(categoryId) {
  return listDishes().filter(function (d) {
    return d.categoryId === categoryId;
  });
}

// 搜索：名称、描述、标签、分类名
function searchDishes(keyword) {
  const kw = String(keyword || '').trim().toLowerCase();
  if (!kw) return [];
  const words = kw.split(/\s+/).filter(Boolean);
  return listDishes().filter(function (d) {
    const cat = CATEGORIES.find(function (c) {
      return c.id === d.categoryId;
    });
    const text = [d.name, d.desc, d.detailDesc, d.badge || '', cat ? cat.name : ''].concat(d.tags || []).join(' ').toLowerCase();
    return words.every(function (w) {
      return text.indexOf(w) >= 0;
    });
  });
}

// ---------- 收藏 ----------
function getFavorites() {
  const list = storage.get(FAVORITES_KEY, []);
  return Array.isArray(list) ? list : [];
}

function isFavorite(dishId) {
  return getFavorites().indexOf(dishId) >= 0;
}

function addFavorite(dishId) {
  if (!getDishById(dishId)) throw new Error('菜品不存在');
  const list = getFavorites();
  if (list.indexOf(dishId) < 0) list.push(dishId);
  storage.set(FAVORITES_KEY, list);
  return list;
}

function removeFavorite(dishId) {
  const next = getFavorites().filter(function (id) {
    return id !== dishId;
  });
  storage.set(FAVORITES_KEY, next);
  return next;
}

function listFavoriteDishes() {
  return getFavorites()
    .map(function (id) {
      return getDish(id);
    })
    .filter(Boolean);
}

module.exports = {
  orderedQtyMap,
  stockRemaining,
  getDish,
  listDishes,
  getCategories,
  listByCategory,
  searchDishes,
  getFavorites,
  isFavorite,
  addFavorite,
  removeFavorite,
  listFavoriteDishes
};