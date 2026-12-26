// 后端接口封装：统一处理 JSON、错误消息（后端返回 {"detail": "中文提示"}）
const TOKEN_KEY = 'shousi:web:token';

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch (e) {
    return '';
  }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch (e) {
    // 忽略存储异常
  }
}

async function request(path, options = {}) {
  const init = { method: options.method || 'GET', headers: {} };
  const token = getToken();
  if (token) init.headers.Authorization = 'Bearer ' + token;
  if (options.body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(options.body);
  }
  let res;
  try {
    res = await fetch('/api' + path, init);
  } catch (e) {
    throw new Error('网络异常：无法连接后端服务，请检查网络后重试');
  }
  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch (e) {
      data = null;
    }
  }
  if (!res.ok) {
    let msg = data && data.detail;
    if (typeof msg !== 'string' || !msg) msg = '请求失败（' + res.status + '）';
    throw new Error(msg);
  }
  return data;
}

export const api = {
  login: (nickname) => request('/auth/login', { method: 'POST', body: { nickname: nickname || '食客' } }),
  getMeta: () => request('/meta'),
  getMenu: (storeId) => request('/menu' + (storeId ? '?storeId=' + encodeURIComponent(storeId) : '')),

  listCoupons: (status) => request('/coupons' + (status ? '?status=' + encodeURIComponent(status) : '')),

  listAddresses: () => request('/addresses'),
  createAddress: (body) => request('/addresses', { method: 'POST', body }),
  updateAddress: (id, body) => request('/addresses/' + encodeURIComponent(id), { method: 'PUT', body }),
  deleteAddress: (id) => request('/addresses/' + encodeURIComponent(id), { method: 'DELETE' }),

  listFavorites: () => request('/favorites'),
  addFavorite: (dishId) => request('/favorites', { method: 'POST', body: { dishId } }),
  removeFavorite: (dishId) => request('/favorites/' + encodeURIComponent(dishId), { method: 'DELETE' }),

  getProfile: () => request('/profile'),
  updateProfile: (body) => request('/profile', { method: 'PUT', body }),

  createOrder: (body) => request('/orders', { method: 'POST', body }),
  listOrders: (filter) => request('/orders?status=' + encodeURIComponent(filter || 'all')),
  getOrder: (orderNo) => request('/orders/' + encodeURIComponent(orderNo)),
  payOrder: (orderNo, channel, simulateFail) =>
    request('/orders/' + encodeURIComponent(orderNo) + '/pay', {
      method: 'POST',
      body: { channel: channel || 'wechat', simulateFail: !!simulateFail },
    }),
  cancelOrder: (orderNo, reason) =>
    request('/orders/' + encodeURIComponent(orderNo) + '/cancel', {
      method: 'POST',
      body: reason ? { reason } : {},
    }),
  rejectOrder: (orderNo, reason) =>
    request('/orders/' + encodeURIComponent(orderNo) + '/reject', { method: 'POST', body: { reason } }),
  transitionOrder: (orderNo, toStatus, reason) =>
    request('/orders/' + encodeURIComponent(orderNo) + '/transition', {
      method: 'POST',
      body: reason ? { toStatus, reason } : { toStatus },
    }),
  reviewOrder: (orderNo, body) =>
    request('/orders/' + encodeURIComponent(orderNo) + '/review', { method: 'POST', body }),
  applyAfterSale: (orderNo, body) =>
    request('/orders/' + encodeURIComponent(orderNo) + '/after-sale', { method: 'POST', body }),
};