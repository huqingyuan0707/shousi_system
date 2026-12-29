const TOKEN_KEY = 'shousi:admin:token'

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || ''
}

export function setToken(token: string) {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
}

async function request(path: string, options: RequestInit = {}) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(options.headers as any) }
  const token = getToken()
  if (token) headers.Authorization = 'Bearer ' + token
  const res = await fetch('/api' + path, { ...options, headers })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.detail || '请求失败')
  return data
}

export const api = {
  login: (username: string, password: string) =>
    request('/admin/login', { method: 'POST', body: JSON.stringify({ username, password }) }),
  stats: (storeId = '') => request('/admin/stats' + (storeId ? '?storeId=' + storeId : '')),
  orders: (status = 'all', storeId = '', q = '') => {
    const params = new URLSearchParams({ status })
    if (storeId) params.set('storeId', storeId)
    if (q) params.set('q', q)
    return request('/admin/orders?' + params.toString())
  },
  order: (orderNo: string) => request('/admin/orders/' + orderNo),
  transition: (orderNo: string, toStatus: string) =>
    request('/admin/orders/' + orderNo + '/transition', { method: 'POST', body: JSON.stringify({ toStatus }) }),
  reject: (orderNo: string, reason: string) =>
    request('/admin/orders/' + orderNo + '/reject', { method: 'POST', body: JSON.stringify({ reason }) }),
  afterSales: () => request('/admin/after-sales'),
  reviewAfterSale: (id: string, decision: string, note = '') =>
    request('/admin/after-sales/' + id + '/review', { method: 'POST', body: JSON.stringify({ decision, note }) }),
  menu: (storeId = '') => request('/admin/menu' + (storeId ? '?storeId=' + storeId : '')),
  updateMenu: (body: any) => request('/admin/menu', { method: 'PUT', body: JSON.stringify(body) }),
  verifyPickup: (pickupCode: string, storeId = '') =>
    request('/admin/pickup/verify', { method: 'POST', body: JSON.stringify({ pickupCode, storeId: storeId || undefined }) })
}

export function formatMoney(fen: number) {
  return '¥' + (Number(fen || 0) / 100).toFixed(2)
}

export function formatTime(ts?: number) {
  if (!ts) return '-'
  const d = new Date(ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
