// 菜单与库存服务：优先读后端 /api/menu 缓存的菜单（库存/售罄以服务端为准），
// 未接入后端时回退内置静态菜单并结合本地订单计算剩余库存、上下架、收藏状态
const storage = require('./storage');
const api = require('./api');
const { CATEGORIES, DISHES } = require('../data/menu');
const { ORDER_STATUS } = require('../config/rules');
const { calcUnitPrice, hasExtraPrice, needsSpecSelection, getDishById } = require('../utils/pricing');

const ORDERS_KEY = 'shousi:orders:v1';
const FAVORITES_KEY = 'shousi:favorites:v1';
const MENU_CACHE_KEY = 'shousi:menuCache:v1';
const MENU_META_KEY = 'shousi:menuMeta:v1';

// 后端菜单缓存（refreshMenu 成功时写入）；无缓存时用静态菜单
function cachedDishes() {
  const list = storage.get(MENU_CACHE_KEY, null);
  return Array.isArray(list) && list.length ? list : null;
}

function sourceDishes() {
  return cachedDishes() || DISHES;
}

function findDish(dishId) {
  return (
    sourceDishes().find(function (d) {
      return d.id === dishId;
    }) || null
  );
}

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
  const dish = findDish(dishId);
  if (!dish) return 0;
  // 后端 enrich 过的菜单自带 stockRemaining，直接采用（服务端扣减库存）
  if (typeof dish.stockRemaining === 'number') return Math.max(0, dish.stockRemaining);
  const ordered = orderedQtyMap()[dishId] || 0;
  return Math.max(0, (dish.stock || 0) - ordered);
}

function getDish(dishId) {
  const dish = findDish(dishId) || getDishById(dishId);
  if (!dish) return null;
  const remain = stockRemaining(dishId);
  return Object.assign({}, dish, {
    stockRemaining: remain,
    soldOut: remain <= 0,
    onSale: dish.onSale !== false,
    favorite: isFavorite(dish.id),
    unitPriceDefault: typeof dish.unitPriceDefault === 'number' ? dish.unitPriceDefault : calcUnitPrice(dish, []),
    hasExtraPrice: typeof dish.hasExtraPrice === 'boolean' ? dish.hasExtraPrice : hasExtraPrice(dish),
    needsSpecSelection:
      typeof dish.needsSpecSelection === 'boolean' ? dish.needsSpecSelection : needsSpecSelection(dish)
  });
}

function listDishes() {
  return sourceDishes().map(function (d) {
    return getDish(d.id);
  });
}

function getCategories() {
  const meta = storage.get(MENU_META_KEY, null);
  return meta && Array.isArray(meta.categories) && meta.categories.length ? meta.categories : CATEGORIES;
}

// 从后端刷新菜单/分类/收藏到本地缓存；未启用 API 或请求失败时保持现有缓存，返回是否刷新成功
function refreshMenu() {
  if (!api.isEnabled()) return Promise.resolve(false);
  return api
    .get('/api/menu')
    .then(function (body) {
      if (!body || !Array.isArray(body.dishes) || !body.dishes.length) return false;
      storage.set(MENU_CACHE_KEY, body.dishes);
      if (Array.isArray(body.categories) && body.categories.length) {
        storage.set(MENU_META_KEY, { categories: body.categories });
      }
      if (Array.isArray(body.favorites)) storage.set(FAVORITES_KEY, body.favorites);
      return true;
    })
    .catch(function () {
      return false;
    });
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
    const cat = getCategories().find(function (c) {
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
  if (!findDish(dishId) && !getDishById(dishId)) throw new Error('菜品不存在');
  const list = getFavorites();
  if (list.indexOf(dishId) < 0) list.push(dishId);
  storage.set(FAVORITES_KEY, list);
  // 同步到后端（尽力而为，失败时下次 refreshMenu 以服务端收藏为准）
  if (api.isEnabled()) api.post('/api/favorites', { dishId: dishId }).catch(function () {});
  return list;
}

function removeFavorite(dishId) {
  const next = getFavorites().filter(function (id) {
    return id !== dishId;
  });
  storage.set(FAVORITES_KEY, next);
  if (api.isEnabled()) api.del('/api/favorites/' + encodeURIComponent(dishId)).catch(function () {});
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
  refreshMenu,
  listByCategory,
  searchDishes,
  getFavorites,
  isFavorite,
  addFavorite,
  removeFavorite,
  listFavoriteDishes
};