import { useEffect } from 'react'

type Req = { url: string; method?: string; data?: any; header?: Record<string, string>; timeout?: number }

const listeners: Record<string, Function[]> = {}

function emit(name: string) {
  ;(listeners[name] || []).forEach((fn) => fn())
}

function withQuery(url: string, data: any) {
  if (!data || typeof data !== 'object') return url
  const qs = new URLSearchParams()
  Object.keys(data).forEach((key) => {
    if (data[key] !== undefined && data[key] !== null) qs.set(key, String(data[key]))
  })
  const encoded = qs.toString()
  if (!encoded) return url
  return url + (url.includes('?') ? '&' : '?') + encoded
}

const Taro = {
  request: async (opts: Req) => {
    const method = (opts.method || 'GET').toUpperCase()
    const url = method === 'GET' ? withQuery(opts.url, opts.data) : opts.url
    const init: RequestInit = { method, headers: opts.header || {} }
    if (method !== 'GET' && opts.data !== undefined) init.body = JSON.stringify(opts.data)
    const res = await fetch(url, init)
    const data = await res.json().catch(() => ({}))
    return { statusCode: res.status, data }
  },
  getStorageSync(key: string) {
    const raw = localStorage.getItem(key)
    if (raw == null) return ''
    try { return JSON.parse(raw) } catch { return raw }
  },
  setStorageSync(key: string, value: any) {
    localStorage.setItem(key, JSON.stringify(value))
  },
  removeStorageSync(key: string) {
    localStorage.removeItem(key)
  },
  navigateTo({ url }: { url: string }) {
    location.hash = '#' + url
    emit('route')
    return Promise.resolve()
  },
  redirectTo({ url }: { url: string }) {
    location.hash = '#' + url
    emit('route')
    return Promise.resolve()
  },
  switchTab({ url }: { url: string }) {
    location.hash = '#' + url.split('?')[0]
    emit('route')
    return Promise.resolve()
  },
  navigateBack() {
    history.back()
    return Promise.resolve()
  },
  showToast({ title }: { title: string }) {
    const el = document.createElement('div')
    el.textContent = title
    el.style.cssText = 'position:fixed;left:50%;bottom:80px;transform:translateX(-50%);background:#1f1d1b;color:#fff;padding:8px 14px;border-radius:8px;z-index:99'
    document.body.appendChild(el)
    setTimeout(() => el.remove(), 1600)
  },
  login: async () => ({ code: 'h5-mock-code' }),
  makePhoneCall: async ({ phoneNumber }: { phoneNumber: string }) => {
    location.href = 'tel:' + phoneNumber
  },
  getCurrentInstance: () => ({ router: parseRoute() }),
  eventCenter: {
    on(name: string, fn: Function) {
      listeners[name] = listeners[name] || []
      listeners[name].push(fn)
    },
    off(name: string, fn: Function) {
      listeners[name] = (listeners[name] || []).filter((item) => item !== fn)
    }
  }
}

export function parseRoute() {
  const raw = (location.hash || '#/pages/menu/index').replace(/^#/, '')
  const [path, qs] = raw.split('?')
  const params: Record<string, string> = {}
  new URLSearchParams(qs || '').forEach((v, k) => { params[k] = v })
  return { path, params }
}

export function useLaunch(fn: () => void) {
  useEffect(() => { fn() }, [])
}
export function useDidShow(fn: () => void) {
  useEffect(() => { fn() }, [])
}
export function useReachBottom(_fn: () => void) {}
export function useRouter() {
  return parseRoute()
}

export default Taro
