// 全局状态与本地持久化（订单/地址等在后端，购物车/登录态/当前门店在 localStorage）
import { api, getToken, setToken } from './api.js';
import * as cartLib from './cart.js';

const STORE_KEY = 'shousi:web:store';
const USER_KEY = 'shousi:web:user';

export const state = {
  meta: null,
  categories: [],
  dishes: [],
  favorites: [],
  cart: [],
  currentStoreId: localStorage.getItem(STORE_KEY) || '',
  deliveryType: 'delivery',
  popup: null,
  cartManage: false,
  // 结算相关（购物车 / 确认订单共用）
  couponId: null,
  checkoutRemark: '',
  pickupTime: '',
  deliveryTime: '',
  pickupContactName: '',
  pickupContactPhone: '',
  payChannel: 'wechat',
  simulateFailNext: false,
  selectedAddressId: null,
  addresses: [],
  coupons: [],
  couponCounts: null,
  // 页面级
  addressSelectMode: false,
  addressForm: null,
  addressSaving: false,
  submitting: false,
  filter: 'all',
  orders: [],
  orderNo: '',
  order: null,
  orderNotFound: false,
  paying: false,
  profile: null,
  reviewDraft: null,
  afterSaleDraft: null,
  user: loadUser(),
};

function loadUser() {
  try {
    if (!getToken()) return null;
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

export function setUser(user) {
  state.user = user;
  try {
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(USER_KEY);
  } catch (e) {
    // 忽略存储异常
  }
  if (!user) setToken('');
}

export async function loginWithNickname(nickname) {
  const data = await api.login(nickname);
  setToken(data.token);
  setUser(data.user);
  return data.user;
}

export function currentStore() {
  const stores = (state.meta && state.meta.stores) || [];
  if (!stores.length) return (state.meta && state.meta.store) || {};
  return (
    stores.find(function (s) {
      return s.id === state.currentStoreId;
    }) || stores[0]
  );
}

export function setCurrentStore(id) {
  state.currentStoreId = id;
  try {
    localStorage.setItem(STORE_KEY, id);
  } catch (e) {
    // 忽略存储异常
  }
}

export function dishById(id) {
  return (
    state.dishes.find(function (d) {
      return d.id === id;
    }) || null
  );
}

export function categoryName(id) {
  const c = state.categories.find(function (x) {
    return x.id === id;
  });
  return c ? c.name : '';
}

export async function loadBase() {
  const results = await Promise.all([api.getMeta(), api.getMenu(state.currentStoreId)]);
  state.meta = results[0];
  state.categories = results[1].categories || [];
  state.dishes = results[1].dishes || [];
  state.favorites = results[1].favorites || [];
  cartLib.init(state.meta.rules);
  state.cart = cartLib.loadCart();
  if (state.meta.stores && state.meta.stores.length) {
    const exists = state.meta.stores.some(function (s) {
      return s.id === state.currentStoreId;
    });
    if (!exists) setCurrentStore(state.meta.stores[0].id);
  }
  state.pickupTime = '';
  state.deliveryTime = (state.meta.deliveryTimeSlots || [])[0] || '尽快送达';
}

export function requireLogin(redirect) {
  if (state.user && getToken()) return true;
  const target = redirect || 'profile';
  location.hash = '#/login?redirect=' + encodeURIComponent(target);
  return false;
}

// 刷新菜单（库存 / 收藏变化后调用）
export async function refreshMenu() {
  const menu = await api.getMenu(state.currentStoreId);
  state.dishes = menu.dishes || [];
  state.favorites = menu.favorites || [];
}

export async function ensureCoupons(force) {
  if (!force && state.coupons && state.coupons.length) return state.coupons;
  const data = await api.listCoupons();
  state.coupons = data.coupons || [];
  state.couponCounts = data.counts || null;
  return state.coupons;
}

export function couponById(id) {
  return (
    (state.coupons || []).find(function (c) {
      return c.id === id;
    }) || null
  );
}

export function payChannelName(id) {
  const list = (state.meta && state.meta.payChannels) || [];
  const item = list.find(function (c) {
    return c.id === id;
  });
  return item ? item.name : id || '';
}