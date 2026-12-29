import Taro from '@tarojs/taro'

const TOKEN_KEY = 'shousi:token'
const USER_KEY = 'shousi:user'

export function apiBase() {
  if (process.env.TARO_ENV === 'h5') return ''
  return 'http://127.0.0.1:8000'
}

export function getToken() {
  return Taro.getStorageSync(TOKEN_KEY) || ''
}

export function setToken(token: string) {
  if (token) Taro.setStorageSync(TOKEN_KEY, token)
  else Taro.removeStorageSync(TOKEN_KEY)
}

export function getUser() {
  return Taro.getStorageSync(USER_KEY) || null
}

export function setUser(user: any) {
  if (user) Taro.setStorageSync(USER_KEY, user)
  else Taro.removeStorageSync(USER_KEY)
}

export function requireLogin(redirect: string) {
  if (getToken()) return true
  Taro.navigateTo({ url: '/pages/login/index?redirect=' + encodeURIComponent(redirect) })
  return false
}

async function request(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, data?: any) {
  const header: Record<string, string> = { 'content-type': 'application/json' }
  const token = getToken()
  if (token) header.Authorization = 'Bearer ' + token
  const res = await Taro.request({
    url: apiBase() + '/api' + path,
    method,
    data,
    header,
    timeout: 10000
  })
  const body: any = res.data
  if (res.statusCode >= 200 && res.statusCode < 300) return body
  if (res.statusCode === 401 && token) {
    // 本地缓存的是失效/过期的旧登录态（如用户数据已重建），清掉避免后续请求继续报错
    setToken('')
    setUser(null)
    const err: any = new Error('登录已失效，请重新登录')
    err.status = 401
    throw err
  }
  const err: any = new Error((body && (body.detail || body.message)) || '请求失败')
  err.status = res.statusCode
  throw err
}

export const api = {
  login: (nickname: string) => request('POST', '/auth/login', { nickname }),
  wechatLogin: (code: string, nickname?: string) => request('POST', '/auth/wechat', { code, nickname }),
  meta: (storeId?: string) => request('GET', '/meta' + (storeId ? '?storeId=' + storeId : '')),
  menu: (storeId?: string) => request('GET', '/menu' + (storeId ? '?storeId=' + storeId : '')),
  coupons: (status?: string) => request('GET', '/coupons' + (status ? '?status=' + status : '')),
  addresses: () => request('GET', '/addresses'),
  createAddress: (body: any) => request('POST', '/addresses', body),
  updateAddress: (id: string, body: any) => request('PUT', '/addresses/' + id, body),
  deleteAddress: (id: string) => request('DELETE', '/addresses/' + id),
  favorites: () => request('GET', '/favorites'),
  addFavorite: (dishId: string) => request('POST', '/favorites', { dishId }),
  removeFavorite: (dishId: string) => request('DELETE', '/favorites/' + dishId),
  profile: () => request('GET', '/profile'),
  updateProfile: (body: any) => request('PUT', '/profile', body),
  createOrder: (body: any) => request('POST', '/orders', body),
  orders: (status = 'all', page?: number) =>
    request('GET', '/orders?status=' + status + (page ? '&page=' + page + '&pageSize=10' : '')),
  order: (orderNo: string) => request('GET', '/orders/' + orderNo),
  pay: (orderNo: string, channel = 'wechat') => request('POST', '/orders/' + orderNo + '/pay', { channel }),
  cancel: (orderNo: string, reason?: string) => request('POST', '/orders/' + orderNo + '/cancel', { reason }),
  review: (orderNo: string, body: any) => request('POST', '/orders/' + orderNo + '/review', body),
  afterSale: (orderNo: string, body: any) => request('POST', '/orders/' + orderNo + '/after-sale', body)
}

export function formatMoney(fen: number) {
  return '¥' + (Number(fen || 0) / 100).toFixed(2)
}

export function dishImage(path: string) {
  if (!path) return ''
  if (path.startsWith('http')) return path
  if (process.env.TARO_ENV === 'h5') return path
  return apiBase() + path
}
